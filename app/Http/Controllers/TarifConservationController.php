<?php

namespace App\Http\Controllers;

use App\Models\TarifConservation;
use Illuminate\Http\Request;
use App\Models\Sortie;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class TarifConservationController extends Controller
{
    /**
     * GET /api/tarifs-conservation
     */
    public function index()
    {
        return response()->json(
            TarifConservation::orderBy('id')->get()
        );
    }

    /**
     * POST /api/tarifs-conservation
     * Ajout d'un tarif de conservation (emplacement + prix/jour).
     */
    public function store(Request $request)
    {
        $data = $request->validate([
            'emplacement' => [
                'required',
                'string',
                'max:255',
                Rule::unique('tarifs_conservation', 'emplacement'),
            ],
            'prix' => ['required', 'numeric', 'min:0', 'max:99999999'],
        ]);

        $tarif = TarifConservation::create([
            'emplacement' => trim($data['emplacement']),
            'prix'        => $data['prix'],
        ]);

        return response()->json($tarif, 201);
    }

    /**
     * PUT /api/tarifs-conservation/{id}
     * Modification du prix uniquement (l'emplacement n'est pas modifiable).
     */
    public function update(Request $request, $id)
    {
        $tarif = TarifConservation::findOrFail($id);

        $data = $request->validate([
            'prix' => ['required', 'numeric', 'min:0', 'max:99999999'],
        ]);

        $recalculees = DB::transaction(function () use ($tarif, $data) {
            $tarif->update(['prix' => $data['prix']]);
            $prix = (float) $data['prix'];

            $nomChambre = mb_strtolower(trim($tarif->emplacement));

            $sorties = Sortie::query()
                ->where('montant_paye', '<=', 0)
                ->whereHas('depot', function ($q) use ($nomChambre) {
                    $q->where(function ($sub) use ($nomChambre) {
                        $sub->whereHas('caisson.chambreFroide', function ($cq) use ($nomChambre) {
                            $cq->whereRaw('LOWER(TRIM(nom)) = ?', [$nomChambre]);
                        })
                        ->orWhere(function ($fb) use ($nomChambre) {
                            $fb->whereNull('caisson_id')
                               ->whereRaw(
                                   "LOWER(TRIM(SPLIT_PART(emplacement, '·', 1))) = ?",
                                   [$nomChambre]
                               );
                        });
                    });
                })
                ->get();

            foreach ($sorties as $sortie) {
                $montantNuits = (int) $sortie->jours * $prix;
                $montantTotal = (float) $sortie->montant_prestations
                              + $montantNuits
                              + (float) $sortie->montant_chapelle;

                $sortie->update([
                    'montant_nuits' => $montantNuits,
                    'montant_total' => $montantTotal,
                    'reste_a_payer' => $montantTotal,
                ]);
            }

            return $sorties->count();
        });

        return response()->json([
            'tarif'               => $tarif->fresh(),
            'sorties_recalculees' => $recalculees,
        ]);
    }

    /**
     * DELETE /api/tarifs-conservation/{id}
     * Suppression protégée : refusée si des sorties non payées sont rattachées.
     */
    public function destroy($id)
    {
        $tarif = TarifConservation::findOrFail($id);

        $nomChambre = mb_strtolower(trim($tarif->emplacement));

        $enCours = Sortie::query()
            ->where('montant_paye', '<=', 0)
            ->whereHas('depot', function ($q) use ($nomChambre) {
                $q->whereHas('caisson.chambreFroide', function ($cq) use ($nomChambre) {
                    $cq->whereRaw('LOWER(TRIM(nom)) = ?', [$nomChambre]);
                });
            })
            ->exists();

        if ($enCours) {
            return response()->json([
                'message' => "Impossible de supprimer : des sorties non payées utilisent ce tarif.",
            ], 422);
        }

        $tarif->delete();

        return response()->json(['message' => 'Tarif supprimé.']);
    }
}