import { useEffect, useMemo, useRef, useState } from "react";
import "./PlanningLevees.css";
import Pagination from "../components/Pagination";
import { usePagination } from "../utils/usePagination";
import api, { asList } from "../services/api";
import { hasPermission } from "../services/session";

/* =====================================================
   OUTILS DATE
===================================================== */

const getLundi = (date) => {
    const d = new Date(date);
    const jour = d.getDay();
    const diff = jour === 0 ? -6 : 1 - jour;
    d.setDate(d.getDate() + diff);
    d.setHours(0, 0, 0, 0);
    return d;
};

const getDimanche = (date) => {
    const lundi = getLundi(date);
    const d = new Date(lundi);
    d.setDate(d.getDate() + 6);
    d.setHours(23, 59, 59, 999);
    return d;
};

const formatDatePourComparaison = (date) => {
    const d = new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const j = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${j}`;
};

const formatPlage = (debut, fin) => {
    const opts = { day: "2-digit", month: "long", year: "numeric" };
    return `${debut.toLocaleDateString("fr-FR", opts)} → ${fin.toLocaleDateString(
        "fr-FR",
        opts
    )}`;
};

const formatPeriode = (mode, debut, fin) => {
    if (mode === "JOUR") {
        return debut.toLocaleDateString("fr-FR", {
            weekday: "long",
            day: "2-digit",
            month: "long",
            year: "numeric",
        });
    }
    if (mode === "MOIS") {
        return debut.toLocaleDateString("fr-FR", {
            month: "long",
            year: "numeric",
        });
    }
    return formatPlage(debut, fin);
};

const nombre = (valeur) => {
    const n = Number(valeur);
    return Number.isFinite(n) ? n : 0;
};

const normaliser = (v) =>
    String(v || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

/* =====================================================
   CRÉNEAUX
===================================================== */

const CRENEAU_DUREE_MIN = 20;
const DEBUT_JOURNEE_MIN = 8 * 60;
const FIN_JOURNEE_MIN = 18 * 60;

const genererCreneaux = () => {
    const liste = [];
    for (let m = DEBUT_JOURNEE_MIN; m + CRENEAU_DUREE_MIN <= FIN_JOURNEE_MIN; m += CRENEAU_DUREE_MIN) {
        const h = String(Math.floor(m / 60)).padStart(2, "0");
        const mn = String(m % 60).padStart(2, "0");
        liste.push(`${h}:${mn}`);
    }
    return liste;
};

const TOUS_LES_CRENEAUX = genererCreneaux();

/* =====================================================
   COMPOSANT
===================================================== */

function PlanningLevees() {
    const [levees, setLevees] = useState([]);
    const [loading, setLoading] = useState(true);

    const [search, setSearch] = useState("");
    const [chapelleFilter, setChapelleFilter] = useState("TOUTES");

    const [error, setError] = useState("");
    const [info, setInfo] = useState("");

    const [chapellesAutorisees, setChapellesAutorisees] = useState([]);

    const [modeAffichage, setModeAffichage] = useState("SEMAINE");
    const [offsetPeriode, setOffsetPeriode] = useState(0);

    /* Drag & drop */
    const [dragId, setDragId] = useState(null);
    const [dragOverId, setDragOverId] = useState(null);

    /* Modale */
    const [modaleEdit, setModaleEdit] = useState({
        open: false,
        levee: null,
        date: "",
        heure: "",
        chapelle: "",
        loading: false,
    });

    /* Export */
    const [exportEnCours, setExportEnCours] = useState(false);

    const peutModifier = hasPermission("levees.update");

    /* =====================================================
       MESSAGE D'INFO TEMPORAIRE
    ===================================================== */

    useEffect(() => {
        if (!info) return;
        const t = setTimeout(() => setInfo(""), 4500);
        return () => clearTimeout(t);
    }, [info]);

    /* =====================================================
       CHARGEMENT
    ===================================================== */

    const chargerLevees = async () => {
        try {
            setLoading(true);
            setError("");
            const liste = asList(await api.levees.list());
            setLevees(liste);
        } catch (err) {
            console.error("ERREUR CHARGEMENT LEVÉES :", err);
            setError("Impossible de charger le planning des levées.");
            setLevees([]);
        } finally {
            setLoading(false);
        }
    };

    const chargerChapelles = async () => {
        try {
            const liste = asList(await api.chapelles.list());
            setChapellesAutorisees(liste);
        } catch (err) {
            console.error("ERREUR CHARGEMENT CHAPELLES :", err);
            setChapellesAutorisees([]);
        }
    };

    useEffect(() => {
        chargerLevees();
        chargerChapelles();
    }, []);

    /* =====================================================
       CHAPELLE AUTORISÉE
    ===================================================== */

    const chapelleAutorisee = (chapelle) => {
        if (!chapelle) return false;
        const valeur = normaliser(chapelle);
        return chapellesAutorisees.some((c) => normaliser(c.nom) === valeur);
    };

    /* =====================================================
       STATUTS
    ===================================================== */

    const normaliserStatut = (statut) =>
        String(statut || "")
            .trim()
            .toUpperCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

    const sortieEstTerminee = (levee) => {
        const s = normaliserStatut(levee?.sortie?.statut);
        return ["TERMINE", "TERMINEE", "VALIDE", "VALIDEE"].includes(s);
    };

    /* =====================================================
       GETTERS
    ===================================================== */

    const getSortie = (levee) => levee?.sortie || null;
    const getDepot = (levee) => levee?.sortie?.depot || levee?.depot || null;

    const getNomDefunt = (levee) => {
        const depot = getDepot(levee);
        if (!depot) return "—";
        const nom = `${depot.nom || ""} ${depot.prenom || ""}`.trim();
        return nom || "—";
    };

    const getCode = (levee) => {
        const depot = getDepot(levee);
        return depot?.code || levee?.code || "—";
    };

    const getChapelle = (levee) => {
        const sortie = getSortie(levee);
        const depot = getDepot(levee);
        return levee?.chapelle || sortie?.chapelle || depot?.chapelle || "—";
    };

    const getDateLevee = (levee) => {
        const sortie = getSortie(levee);
        return levee?.date || levee?.date_levee || levee?.dateLevee || sortie?.date || "";
    };

    const getHeureLevee = (levee) => {
        const sortie = getSortie(levee);
        return levee?.heure || levee?.heure_levee || levee?.heureLevee || sortie?.heure || "";
    };

    const getDateComparable = (levee) => {
        const date = getDateLevee(levee);
        if (!date) return "";
        return String(date).substring(0, 10);
    };

    const afficherDate = (date) => {
        if (!date) return "—";
        const valeur = String(date);
        if (/^\d{4}-\d{2}-\d{2}/.test(valeur)) {
            const [annee, mois, jour] = valeur.substring(0, 10).split("-");
            return `${jour}/${mois}/${annee}`;
        }
        const resultat = new Date(date);
        if (Number.isNaN(resultat.getTime())) return "—";
        return resultat.toLocaleDateString("fr-FR");
    };

    const afficherHeure = (heure) => {
        if (!heure) return "--:--";
        return String(heure).substring(0, 5);
    };

    /* =====================================================
       LEVÉE PASSÉE ?
    ===================================================== */

    const leveeEstPassee = (levee) => {
        const dateLevee = getDateLevee(levee);
        const heureLevee = getHeureLevee(levee);
        if (!dateLevee) return false;

        const dateStr = String(dateLevee).substring(0, 10);
        const heureStr = heureLevee ? String(heureLevee).substring(0, 5) : "00:00";
        const dateHeure = new Date(`${dateStr}T${heureStr}:00`);
        if (Number.isNaN(dateHeure.getTime())) return false;
        return dateHeure < new Date();
    };

    /* =====================================================
       STATUT AFFICHÉ
    ===================================================== */

    const getStatutLevee = (levee) => {
        if (leveeEstPassee(levee)) return "TERMINÉ";
        const statut = normaliserStatut(levee?.statut);
        if (statut.includes("CONFIRM")) return "CONFIRMÉ";
        if (statut.includes("ATTENTE")) return "EN ATTENTE";
        if (statut.includes("TERMIN")) return "TERMINÉ";
        return "PLANIFIÉ";
    };

    const getStatutClass = (statut) => {
        const v = normaliserStatut(statut);
        if (v.includes("TERMIN")) return "termine";
        if (v.includes("CONFIRM")) return "confirme";
        if (v.includes("ATTENTE")) return "attente";
        return "planifie";
    };

    /* =====================================================
       PÉRIODE
    ===================================================== */

    const periode = useMemo(() => {
        const aujourdHui = new Date();

        if (modeAffichage === "JOUR") {
            const jour = new Date(aujourdHui);
            jour.setDate(jour.getDate() + offsetPeriode);
            jour.setHours(0, 0, 0, 0);
            const fin = new Date(jour);
            fin.setHours(23, 59, 59, 999);
            return { debut: jour, fin };
        }

        if (modeAffichage === "MOIS") {
            const ref = new Date(
                aujourdHui.getFullYear(),
                aujourdHui.getMonth() + offsetPeriode,
                1
            );
            const debut = new Date(ref.getFullYear(), ref.getMonth(), 1, 0, 0, 0, 0);
            const fin = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59, 999);
            return { debut, fin };
        }

        const reference = new Date(aujourdHui);
        reference.setDate(reference.getDate() + offsetPeriode * 7);
        return { debut: getLundi(reference), fin: getDimanche(reference) };
    }, [modeAffichage, offsetPeriode]);

    const debutStr = formatDatePourComparaison(periode.debut);
    const finStr = formatDatePourComparaison(periode.fin);

    /* =====================================================
       FILTRE PÉRIODE
    ===================================================== */

    const leveesDeLaPeriode = useMemo(() => {
        return levees.filter((levee) => {
            if (!sortieEstTerminee(levee)) return false;
            const dateLevee = getDateComparable(levee);
            if (!dateLevee) return false;
            if (dateLevee < debutStr || dateLevee > finStr) return false;
            if (!chapelleAutorisee(getChapelle(levee))) return false;
            return true;
        });
    }, [levees, debutStr, finStr, chapellesAutorisees]);

    const chapelles = useMemo(() => {
        const liste = leveesDeLaPeriode
            .map((levee) => getChapelle(levee))
            .filter((c) => c && c !== "—");
        return [...new Set(liste)].sort((a, b) => a.localeCompare(b));
    }, [leveesDeLaPeriode]);

    /* =====================================================
       FILTRES + TRI
    ===================================================== */

    const leveesFiltrees = useMemo(() => {
        const recherche = search.toLowerCase().trim();

        const resultat = leveesDeLaPeriode.filter((levee) => {
            const defunt = getNomDefunt(levee).toLowerCase();
            const code = getCode(levee).toLowerCase();
            const chapelle = getChapelle(levee).toLowerCase();
            const statut = getStatutLevee(levee).toLowerCase();

            const correspondRecherche =
                !recherche ||
                defunt.includes(recherche) ||
                code.includes(recherche) ||
                chapelle.includes(recherche) ||
                statut.includes(recherche);

            const correspondChapelle =
                chapelleFilter === "TOUTES" || getChapelle(levee) === chapelleFilter;

            return correspondRecherche && correspondChapelle;
        });

        return resultat.sort((a, b) => {
            const aTermine = getStatutLevee(a) === "TERMINÉ";
            const bTermine = getStatutLevee(b) === "TERMINÉ";
            if (aTermine !== bTermine) return aTermine ? 1 : -1;

            const dateA = getDateComparable(a);
            const dateB = getDateComparable(b);
            if (dateA !== dateB) return dateA.localeCompare(dateB);

            const heureA = getHeureLevee(a) || "";
            const heureB = getHeureLevee(b) || "";
            return heureA.localeCompare(heureB);
        });
    }, [leveesDeLaPeriode, search, chapelleFilter]);

    const paginationLevees = usePagination(leveesFiltrees, {
        tailleInitiale: 10,
        resetKey: `${modeAffichage}::${offsetPeriode}::${search}::${chapelleFilter}`,
    });

    /* =====================================================
       NAVIGATION
    ===================================================== */

    const periodePrecedente = () => setOffsetPeriode((v) => v - 1);
    const periodeSuivante = () => setOffsetPeriode((v) => v + 1);
    const periodeActuelle = () => setOffsetPeriode(0);
    const estPeriodeActuelle = offsetPeriode === 0;

    const changerMode = (mode) => {
        setModeAffichage(mode);
        setOffsetPeriode(0);
    };

    const libellePeriodeActuelle = () => {
        if (estPeriodeActuelle) {
            if (modeAffichage === "JOUR") return "Aujourd'hui";
            if (modeAffichage === "MOIS") return "Mois en cours";
            return "Semaine en cours";
        }
        if (modeAffichage === "JOUR") {
            return offsetPeriode === -1 ? "Hier" : offsetPeriode === 1 ? "Demain" : `Jour ${offsetPeriode > 0 ? "+" : ""}${offsetPeriode}`;
        }
        if (modeAffichage === "MOIS") {
            return offsetPeriode === -1 ? "Mois précédent" : offsetPeriode === 1 ? "Mois prochain" : `Mois ${offsetPeriode > 0 ? "+" : ""}${offsetPeriode}`;
        }
        return offsetPeriode === -1 ? "Semaine précédente" : offsetPeriode === 1 ? "Semaine prochaine" : `Semaine ${offsetPeriode > 0 ? "+" : ""}${offsetPeriode}`;
    };

    const actualiser = () => {
        chargerLevees();
        chargerChapelles();
    };

    /* =====================================================
       EXPORT CSV
    ===================================================== */

    const exporterExcel = () => {
        if (exportEnCours) return;

        if (leveesFiltrees.length === 0) {
            setError("Aucune levée à exporter sur cette période.");
            return;
        }

        setExportEnCours(true);
        setError("");

        try {
            const entetes = [
                "N°", "Date", "Heure", "Chapelle", "Code", "Défunt",
                "Récupérateur", "Téléphone", "Statut",
            ];

            const echapper = (v) =>
                `"${String(v ?? "").replace(/"/g, '""')}"`;

            const lignesCsv = leveesFiltrees.map((levee, i) => {
                return [
                    i + 1,
                    afficherDate(getDateLevee(levee)),
                    afficherHeure(getHeureLevee(levee)),
                    getChapelle(levee) === "—" ? "" : getChapelle(levee),
                    getCode(levee) === "—" ? "" : getCode(levee),
                    getNomDefunt(levee) === "—" ? "" : getNomDefunt(levee),
                    levee?.sortie?.recuperateur || getDepot(levee)?.contact_nom || "",
                    getDepot(levee)?.contact_telephone || "",
                    getStatutLevee(levee),
                ]
                    .map(echapper)
                    .join(";");
            });

            const csv =
                "\uFEFF" +
                [entetes.map(echapper).join(";")]
                    .concat(lignesCsv)
                    .join("\r\n");

            const nomFichier =
                debutStr === finStr
                    ? `Levees_${debutStr}.csv`
                    : `Levees_${debutStr}_au_${finStr}.csv`;

            const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const lien = document.createElement("a");
            lien.href = url;
            lien.download = nomFichier;
            document.body.appendChild(lien);
            lien.click();
            lien.remove();
            URL.revokeObjectURL(url);

            setInfo(
                `Fichier « ${nomFichier} » téléchargé (${leveesFiltrees.length} levée(s)).`
            );
        } catch (err) {
            console.error("ERREUR EXPORT CSV :", err);
            setError("Impossible d'exporter le fichier.");
        } finally {
            setExportEnCours(false);
        }
    };

    /* =====================================================
       MODALE
    ===================================================== */

    const ouvrirModification = (levee) => {
        if (!peutModifier) return;
        setModaleEdit({
            open: true,
            levee,
            date: String(getDateLevee(levee)).substring(0, 10),
            heure: afficherHeure(getHeureLevee(levee)),
            chapelle: getChapelle(levee) === "—" ? "" : getChapelle(levee),
            loading: false,
        });
    };

    const fermerModale = () => {
        if (modaleEdit.loading) return;
        setModaleEdit({
            open: false, levee: null, date: "", heure: "", chapelle: "", loading: false,
        });
    };

    const creneauxOccupesDuJour = useMemo(() => {
        if (!modaleEdit.open || !modaleEdit.date) return new Set();
        return new Set(
            levees
                .filter((l) => l.id !== modaleEdit.levee?.id)
                .filter((l) => getDateComparable(l) === modaleEdit.date)
                .map((l) => afficherHeure(getHeureLevee(l)))
        );
    }, [modaleEdit.open, modaleEdit.date, modaleEdit.levee, levees]);

    const creneauxDisponibles = useMemo(
        () => TOUS_LES_CRENEAUX.filter((c) => !creneauxOccupesDuJour.has(c)),
        [creneauxOccupesDuJour]
    );

    const trouverConflit = (date, heure, idExclu) => {
        return (
            levees.find(
                (l) =>
                    l.id !== idExclu &&
                    getDateComparable(l) === date &&
                    afficherHeure(getHeureLevee(l)) === heure
            ) || null
        );
    };

    const sauvegarderModification = async () => {
        if (!peutModifier) return;
        const { levee, date, heure, chapelle } = modaleEdit;
        if (!levee) return;
        if (!date) { setError("Veuillez renseigner une date."); return; }
        if (!heure) { setError("Veuillez renseigner une heure."); return; }

        setModaleEdit((m) => ({ ...m, loading: true }));
        setError("");

        try {
            await api.levees.deplacer(levee.id, { date, heure, chapelle: chapelle || null });
            setModaleEdit({ open: false, levee: null, date: "", heure: "", chapelle: "", loading: false });
            await chargerLevees();
        } catch (err) {
            console.error("ERREUR DÉPLACEMENT :", err);
            setError(err?.message || "Impossible de déplacer la levée.");
            setModaleEdit((m) => ({ ...m, loading: false }));
        }
    };

    /* =====================================================
       ÉCHANGE (drag & drop)
    ===================================================== */

    const echangerLevees = async (idA, idB) => {
        if (!peutModifier || !idA || !idB || idA === idB) return;
        setError("");
        try {
            await api.levees.echanger(idA, idB);
            await chargerLevees();
        } catch (err) {
            console.error("ERREUR ÉCHANGE :", err);
            setError(err?.message || "Impossible d'échanger les levées.");
        }
    };

    const onDragStart = (e, levee) => {
        if (!peutModifier || getStatutLevee(levee) === "TERMINÉ") { e.preventDefault(); return; }
        setDragId(levee.id);
    };

    const onDragOver = (e, levee) => {
        if (!peutModifier || getStatutLevee(levee) === "TERMINÉ") return;
        e.preventDefault();
        if (dragOverId !== levee.id) setDragOverId(levee.id);
    };

    const onDrop = (e, levee) => {
        e.preventDefault();
        if (!peutModifier || getStatutLevee(levee) === "TERMINÉ") {
            setDragId(null);
            setDragOverId(null);
            return;
        }
        const source = dragId;
        setDragId(null);
        setDragOverId(null);
        if (source && source !== levee.id) echangerLevees(source, levee.id);
    };

    /* =====================================================
       AFFICHAGE
    ===================================================== */

    return (
        <div className="levees-page">

            <header className="levees-header">
                <div className="levees-title">
                    <strong>PLANNING DES LEVÉES</strong>
                </div>
            </header>

            {error && <div className="levees-error">{error}</div>}
            {info && <div className="levees-info">{info}</div>}

            {/* TOOLBAR */}
            <div className="levees-toolbar">

                <div className="levees-search">
                    <span>⌕</span>
                    <input
                        type="text"
                        placeholder="Rechercher par code, défunt ou chapelle..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>

                <div className="levees-filter">
                    <label>CHAPELLE</label>
                    <select
                        value={chapelleFilter}
                        onChange={(e) => setChapelleFilter(e.target.value)}
                    >
                        <option value="TOUTES">TOUTES</option>
                        {chapelles.map((chapelle) => (
                            <option key={chapelle} value={chapelle}>{chapelle}</option>
                        ))}
                    </select>
                </div>

                <div className="levees-filter">
                    <label>VUE PAR</label>
                    <select
                        value={modeAffichage}
                        onChange={(e) => changerMode(e.target.value)}
                    >
                        <option value="JOUR">JOUR</option>
                        <option value="SEMAINE">SEMAINE</option>
                        <option value="MOIS">MOIS</option>
                    </select>
                </div>

                <div className="levees-week-nav">
                    <button type="button" className="week-btn" onClick={periodePrecedente} title="Période précédente">‹</button>
                    <button
                        type="button"
                        className={`week-btn-today ${estPeriodeActuelle ? "active" : ""}`}
                        onClick={periodeActuelle}
                    >
                        {libellePeriodeActuelle()}
                    </button>
                    <button type="button" className="week-btn" onClick={periodeSuivante} title="Période suivante">›</button>
                </div>

                <button
                    type="button"
                    className="levees-export"
                    onClick={exporterExcel}
                    disabled={exportEnCours || loading || leveesFiltrees.length === 0}
                    title="Exporter les levées affichées vers Excel"
                >
                    {exportEnCours ? "⏳ Export…" : "⬇ Excel"}
                </button>

                <button className="levees-refresh" onClick={actualiser} title="Actualiser">↻</button>
            </div>

            {/* BOARD */}
            <div className={`levees-board ${peutModifier ? "" : "sans-actions"}`}>

                {/* BANDEAU SIMPLE : période + compteur */}
                <div className="departure-banner">
                    <div className="banner-info">
                        <span className="banner-info-label">PÉRIODE</span>
                        <strong className="banner-info-periode">
                            {formatPeriode(modeAffichage, periode.debut, periode.fin)}
                        </strong>
                    </div>

                    <div className="departure-number">
                        <strong>{leveesFiltrees.length}</strong>
                        <small>Levée(s)</small>
                    </div>
                </div>

                {/* TABLEAU */}
                <div className="levees-columns">
                    <div>DATE</div>
                    <div>HEURE</div>
                    <div>CHAPELLE</div>
                    <div>CODE</div>
                    <div>DÉFUNT</div>
                    <div>STATUT</div>
                    {peutModifier && <div>ACTIONS</div>}
                </div>

                {loading ? (
                    <div className="levees-empty">
                        <div className="loading-icon">↻</div>
                        CHARGEMENT DU PLANNING...
                    </div>
                ) : leveesFiltrees.length === 0 ? (
                    <div className="levees-empty">
                        <div className="empty-icon">—</div>
                        {estPeriodeActuelle
                            ? "AUCUNE LEVÉE PROGRAMMÉE SUR CETTE PÉRIODE"
                            : "AUCUNE LEVÉE POUR CETTE PÉRIODE"}
                    </div>
                ) : (
                    paginationLevees.items.map((levee) => {
                        const statut = getStatutLevee(levee);
                        const estTerminee = statut === "TERMINÉ";

                        return (
                            <div
                                className={[
                                    "levee-row",
                                    estTerminee ? "levee-terminee" : "",
                                    dragOverId === levee.id ? "drag-over" : "",
                                    dragId === levee.id ? "dragging" : "",
                                ].join(" ").trim()}
                                key={levee.id}
                                draggable={peutModifier && !estTerminee}
                                onDragStart={(e) => onDragStart(e, levee)}
                                onDragOver={(e) => onDragOver(e, levee)}
                                onDragLeave={() => setDragOverId(null)}
                                onDrop={(e) => onDrop(e, levee)}
                                onDragEnd={() => { setDragId(null); setDragOverId(null); }}
                            >
                                <div className="levee-date-cell">
                                    <strong>{afficherDate(getDateLevee(levee))}</strong>
                                </div>

                                <div className="levee-time-cell">
                                    <strong>{afficherHeure(getHeureLevee(levee))}</strong>
                                </div>

                                <div className="levee-chapelle-cell">
                                    <span>{getChapelle(levee)}</span>
                                </div>

                                <div>
                                    <span className="levee-code">{getCode(levee)}</span>
                                </div>

                                <div className="levee-defunt">
                                    <strong>{getNomDefunt(levee)}</strong>
                                </div>

                                <div>
                                    <span className={`levee-status ${getStatutClass(statut)}`}>
                                        <span className="status-dot"></span>
                                        {statut}
                                    </span>
                                </div>

                                {peutModifier && (
                                    <div className="levee-actions-cell">
                                        <button
                                            className="btn-edit-row"
                                            onClick={() => ouvrirModification(levee)}
                                            disabled={estTerminee}
                                            title={estTerminee ? "Levée terminée" : "Modifier la levée"}
                                        >
                                            Modifier
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}

                {!loading && leveesFiltrees.length > 0 && (
                    <Pagination
                        page={paginationLevees.page}
                        pages={paginationLevees.pages}
                        total={paginationLevees.total}
                        taille={paginationLevees.taille}
                        onPage={paginationLevees.setPage}
                        onTaille={paginationLevees.setTaille}
                        element="levée"
                    />
                )}

                <div className="levees-footer">
                    <span>{leveesFiltrees.length} LEVÉE(S) AFFICHÉE(S)</span>
                    <span>PÉRIODE : {formatPeriode(modeAffichage, periode.debut, periode.fin)}</span>
                </div>
            </div>

            {/* MODALE */}
            {modaleEdit.open && modaleEdit.levee && (
                <div className="levees-modal-overlay" onClick={fermerModale}>
                    <div className="levees-modal" onClick={(e) => e.stopPropagation()}>
                        <h3>Modifier la levée</h3>
                        <p className="levees-modal-sub">
                            {getCode(modaleEdit.levee)} — {getNomDefunt(modaleEdit.levee)}
                        </p>

                        <div className="form-field">
                            <label>Date</label>
                            <input
                                type="date"
                                value={modaleEdit.date}
                                onChange={(e) => setModaleEdit((m) => ({ ...m, date: e.target.value, heure: "" }))}
                            />
                        </div>

                        <div className="form-field">
                            <label>Heure</label>
                            <div className="heure-picker">
                                <select
                                    value={modaleEdit.heure}
                                    onChange={(e) => setModaleEdit((m) => ({ ...m, heure: e.target.value }))}
                                >
                                    <option value="">— Choisir un créneau —</option>
                                    {modaleEdit.heure && (
                                        <option value={modaleEdit.heure}>{modaleEdit.heure} (actuelle)</option>
                                    )}
                                    {creneauxDisponibles
                                        .filter((c) => c !== modaleEdit.heure)
                                        .map((c) => (
                                            <option key={c} value={c}>{c} — libre</option>
                                        ))}
                                    {[...creneauxOccupesDuJour]
                                        .sort()
                                        .filter((c) => c !== modaleEdit.heure)
                                        .map((c) => {
                                            const occupant = trouverConflit(modaleEdit.date, c, modaleEdit.levee.id);
                                            return (
                                                <option key={`occ-${c}`} value={c}>
                                                    {c} — occupé ({getNomDefunt(occupant)}) → échange
                                                </option>
                                            );
                                        })}
                                </select>
                                <input
                                    type="time"
                                    step="60"
                                    value={modaleEdit.heure}
                                    onChange={(e) => setModaleEdit((m) => ({ ...m, heure: e.target.value }))}
                                    title="Saisir une heure librement"
                                />
                            </div>
                            <small>
                                {creneauxDisponibles.length} créneau(x) libre(s) ce jour.
                                Saisir une heure occupée déclenchera un échange automatique.
                            </small>
                            <div className="heure-dispo">
                                {creneauxDisponibles.slice(0, 12).map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        className="heure-chip"
                                        onClick={() => setModaleEdit((m) => ({ ...m, heure: c }))}
                                    >
                                        {c}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="form-field">
                            <label>Chapelle</label>
                            <select
                                value={modaleEdit.chapelle}
                                onChange={(e) => setModaleEdit((m) => ({ ...m, chapelle: e.target.value }))}
                            >
                                <option value="">— Aucune —</option>
                                {chapellesAutorisees.map((c) => (
                                    <option key={c.id} value={c.nom}>{c.nom}</option>
                                ))}
                            </select>
                        </div>

                        {(() => {
                            const conflit = trouverConflit(modaleEdit.date, modaleEdit.heure, modaleEdit.levee.id);
                            if (!conflit) return null;
                            return (
                                <div className="levees-modal-warning">
                                    ⚠️ Ce créneau est déjà occupé par <strong>{getNomDefunt(conflit)}</strong>.
                                    Les deux levées échangeront leurs créneaux.
                                </div>
                            );
                        })()}

                        <div className="levees-modal-actions">
                            <button className="secondary-button" onClick={fermerModale} disabled={modaleEdit.loading}>
                                Annuler
                            </button>
                            <button className="primary-button" onClick={sauvegarderModification} disabled={modaleEdit.loading}>
                                {modaleEdit.loading ? "Enregistrement..." : "Enregistrer"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default PlanningLevees;