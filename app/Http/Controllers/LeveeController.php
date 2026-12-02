<?php

namespace App\Http\Controllers;

use App\Models\Chapelle;
use App\Models\Levee;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LeveeController extends Controller
{
    /**
     * Afficher toutes les levées.
     */
    public function index()
    {
        $levees = Levee::with([
            'sortie.depot'
        ])
        ->orderBy('date')
        ->orderBy('heure')
        ->get();

        return response()->json($levees);
    }

    /**
     * POST /api/levees/{levee}/deplacer
     *
     * Modifie la date / l'heure / la chapelle d'une levée.
     * Si le créneau cible est déjà occupé par une autre levée,
     * les deux levées échangent automatiquement leurs créneaux
     * (date + heure). Opération atomique.
     */
    public function deplacer(Request $request, Levee $levee)
    {
        $validated = $request->validate([
            'date'          => 'required|date_format:Y-m-d',
            'heure'         => 'required|date_format:H:i',
            'chapelle'      => 'nullable|string|max:255',
            'echanger_avec' => 'nullable|integer|exists:levees,id',
        ]);

        /* La chapelle doit être active si fournie */
        if (!empty($validated['chapelle'])) {
            $chapelleActive = Chapelle::where('actif', true)
                ->where('nom', $validated['chapelle'])
                ->exists();

            if (!$chapelleActive) {
                return response()->json([
                    'message' => "La chapelle choisie n'est pas active.",
                ], 422);
            }
        }

        /* La levée ne doit pas être terminée (sortie validée) */
        if ($levee->sortie && in_array(
            strtoupper($levee->sortie->statut ?? ''),
            ['TERMINE', 'TERMINEE', 'VALIDE', 'VALIDEE'],
            true
        )) {
            return response()->json([
                'message' => 'Cette levée est terminée et ne peut plus être déplacée.',
            ], 422);
        }

        try {
            $resultat = DB::transaction(function () use ($levee, $validated) {

                /* Recherche du conflit */
                $conflit = null;

                if (!empty($validated['echanger_avec'])) {
                    $conflit = Levee::find($validated['echanger_avec']);
                } else {
                    $conflit = Levee::where('date', $validated['date'])
                        ->where('heure', $validated['heure'])
                        ->where('id', '!=', $levee->id)
                        ->lockForUpdate()
                        ->first();
                }

                $ancienneDate  = $levee->date;
                $ancienneHeure = $levee->heure;

                /* Échange de créneaux si conflit */
                if ($conflit && $conflit->id !== $levee->id) {
                    $conflit->update([
                        'date'  => $ancienneDate,
                        'heure' => $ancienneHeure,
                    ]);
                }

                $levee->update([
                    'date'     => $validated['date'],
                    'heure'    => $validated['heure'],
                    'chapelle' => $validated['chapelle'] ?? $levee->chapelle,
                ]);

                return [
                    'echange' => $conflit ? true : false,
                    'conflit' => $conflit?->id,
                ];
            });

            return response()->json([
                'message' => $resultat['echange']
                    ? 'Créneaux échangés avec succès.'
                    : 'Levée déplacée avec succès.',
                'echange' => $resultat['echange'],
            ]);
        } catch (\Throwable $e) {
            report($e);
            return response()->json([
                'message' => 'Impossible de déplacer la levée.',
            ], 500);
        }
    }

    /**
     * POST /api/levees/echanger
     *
     * Échange les créneaux (date + heure) de deux levées.
     * Utilisé par le glisser-déposer.
     */
    public function echanger(Request $request)
    {
        $validated = $request->validate([
            'id_a' => 'required|integer|exists:levees,id',
            'id_b' => 'required|integer|exists:levees,id|different:id_a',
        ]);

        try {
            DB::transaction(function () use ($validated) {
                $a = Levee::lockForUpdate()->findOrFail($validated['id_a']);
                $b = Levee::lockForUpdate()->findOrFail($validated['id_b']);

                $dateA  = $a->date;
                $heureA = $a->heure;

                $a->update([
                    'date'  => $b->date,
                    'heure' => $b->heure,
                ]);

                $b->update([
                    'date'  => $dateA,
                    'heure' => $heureA,
                ]);
            });

            return response()->json([
                'message' => 'Créneaux échangés avec succès.',
            ]);
        } catch (\Throwable $e) {
            report($e);
            return response()->json([
                'message' => "Impossible d'échanger les levées.",
            ], 500);
        }
    }
}