/* ============================================================
   API REST PRINCIPALE — POINT D'ENTRÉE UNIQUE
   ------------------------------------------------------------
   Toutes les pages passent par ce fichier pour parler au
   backend Laravel. Aucune URL ne doit être écrite en dur dans
   les composants.

   Usage :
       import api from "../services/api";
       const depots = await api.depots.list();
       await api.depots.create(donnees);

   Chaque fonction renvoie directement le corps JSON de la
   réponse. En cas d'erreur, une ApiError est levée
   (error.message, error.status, error.errors, error.firstMessage).
============================================================ */

import { get, post, put, del } from "./http";

/* Normalise une réponse "liste" quelle que soit sa forme
   ([...], {data: [...]}, {depots: [...]}, pagination...). */
export function asList(data, ...cles) {
    if (Array.isArray(data)) return data;
    for (const cle of [...cles, "data"]) {
        if (Array.isArray(data?.[cle])) return data[cle];
    }
    return [];
}

/* ------------------------------------------------------------
   Fabrique CRUD standard pour une ressource REST.
   `remove(id, options)` accepte désormais un objet d'options
   transmis au body de la requête DELETE :
       await api.sorties.remove(30, { force: true });
       await api.sorties.remove(30, { force: true, raison: "..." });
       await api.sorties.remove(30);           // suppression simple
------------------------------------------------------------ */
const ressource = (base) => ({
    list: (params) => get(`/${base}`, params),
    get: (id) => get(`/${base}/${id}`),
    create: (donnees) => post(`/${base}`, donnees),
    update: (id, donnees) => put(`/${base}/${id}`, donnees),
    remove: (id, options = {}) => del(`/${base}/${id}`, options),
});

/* ---------------- AUTHENTIFICATION ---------------- */
export const auth = {
    login: (name, password) =>
        post("/login", { name, password }, { skipAuthRedirect: true }),
    logout: () => post("/logout", null, { skipAuthRedirect: true }),
    me: (config) => get("/me", undefined, config),
    changePassword: (donnees) => put("/me/password", donnees),
};

/* ---------------- MÉTIER ---------------- */
export const depots = {
    ...ressource("depots"),
    disponibles: () => get("/depots-disponibles"),
    caissonsDisponibles: (depotId) =>
        get(
            "/caissons-disponibles",
            depotId ? { depot_id: depotId } : undefined
        ),
    assignBox: (id, caisson_id) => put(`/depots/${id}/box`, { caisson_id }),
    sceller: (id) => put(`/depots/${id}/sceller`, {}),
    desceller: (id) => put(`/depots/${id}/desceller`, {}),
};

/* ------------------------------------------------------------
   SORTIES — inclut la suppression forcée d'une sortie validée
   ------------------------------------------------------------
   Exemples :
       await api.sorties.remove(id);
       await api.sorties.remove(id, { force: true });
       await api.sorties.remove(id, { force: true, raison: "..." });
------------------------------------------------------------ */
export const sorties = {
    ...ressource("sorties"),
    corpsDisponibles: () => get("/sorties/corps-disponibles"),
    paiement: (id, montant_paye) =>
        post(`/sorties/${id}/paiement`, { montant_paye }),
};

export const transferts = ressource("transferts");

export const dashboard = {
    get: () => get("/dashboard"),
};

export const recherche = {
    globale: (texte, config) => get("/recherche", { q: texte }, config),
};

export const levees = {
    list: (params) => get("/levees", params),
    deplacer: (id, payload) => post(`/levees/${id}/deplacer`, payload),
    echanger: (idA, idB) =>
        post("/levees/echanger", { id_a: idA, id_b: idB }),
};

export const declarations = {
    ...ressource("declarations"),
    dashboard: () => get("/declarations/dashboard"),
    defunts: () => get("/declarations/defunts"),
    depot: (depotId) => get(`/declarations/depot/${depotId}`),
};

export const statistiques = {
    get: (params) => get("/statistiques", params),
};

/* ---------------- CONSTAT DE DÉCÈS ---------------- */
export const constats = {
    ...ressource("constat-deces"),

    /* Pré-remplissage depuis un dépôt */
    prefill: (depotId) => get(`/depots/${depotId}/constat-prefill`),

    /* Récupération du constat existant */
    getByDepot: (depotId) => get(`/constat-deces/depot/${depotId}`),
};

/* ---------------- RÉFÉRENTIELS ---------------- */
export const prestations = {
    ...ressource("prestations"),
    listAdmin: () => get("/prestations-admin"),
};

export const tarifs = {
    list: () => get("/tarifs-conservation"),
    create: (donnees) => post("/tarifs-conservation", donnees),
    update: (id, prix) => put(`/tarifs-conservation/${id}`, { prix }),
    remove: (id) => del(`/tarifs-conservation/${id}`),
};

export const chapelles = {
    ...ressource("chapelles"),
    listAdmin: () => get("/chapelles-admin"),
};

export const professions = {
    list: (recherche = "") => get("/professions", { recherche }),
    create: (nom) => post("/professions", { nom }),
};

export const etats = {
    list: (recherche = "") => get("/etats", { recherche }),
    create: (nom) => post("/etats", { nom }),
};

export const services = {
    list: (recherche = "") => get("/services", { recherche }),
    create: (nom) => post("/services", { nom }),
    update: (id, nom) => put(`/services/${id}`, { nom }),
    remove: (id) => del(`/services/${id}`),
};

/* ---------------- EMPLACEMENTS ---------------- */
export const emplacements = {
    plan: () => get("/emplacements/plan"),
    chambres: {
        list: () => get("/chambres-froides"),
        create: (donnees) => post("/chambres-froides", donnees),
        update: (id, donnees) => put(`/chambres-froides/${id}`, donnees),
        toggleActif: (id) => put(`/chambres-froides/${id}/actif`, {}),
        ajouterCaisson: (id, code) => {
            const corps =
                code && String(code).trim()
                    ? { code: String(code).trim() }
                    : {};
            return post(`/chambres-froides/${id}/caissons`, corps);
        },
    },
    caissons: {
        update: (id, donnees) => put(`/caissons/${id}`, donnees),
        toggleActif: (id) => put(`/caissons/${id}/actif`, {}),
        reordonner: (chambreId, caissons) =>
            put(`/chambres-froides/${chambreId}/caissons/ordre`, { caissons }),
    },
};

/* ---------------- ADMINISTRATION ---------------- */
export const utilisateurs = {
    ...ressource("utilisateurs"),
    toggleActif: (id) => post(`/utilisateurs/${id}/toggle-actif`),
};

export const roles = ressource("roles");

export const permissions = {
    list: () => get("/permissions"),
};

export const historique = {
    list: (params) => get("/historique", params),
};

export const corbeille = {
    list: (params) => get("/corbeille", params),
    get: (id) => get(`/corbeille/${id}`),
};

const api = {
    auth,
    depots,
    sorties,
    transferts,
    dashboard,
    recherche,
    levees,
    declarations,
    statistiques,
    constats,
    prestations,
    chapelles,
    professions,
    etats,
    tarifs,
    services,
    emplacements,
    utilisateurs,
    roles,
    permissions,
    historique,
    corbeille,
};

export default api;