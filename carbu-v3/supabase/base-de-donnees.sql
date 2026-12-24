-- FULLX : base de données de l'Espace Pro.
-- À coller en entier dans Supabase > SQL Editor, puis « Run ». Peut être relancé sans perte de données.
--
-- Principe : les tables sont dans le schéma « carbu », invisible depuis internet.
-- L'application ne passe que par les fonctions pro_* (Espace Pro, compte obligatoire) et fx_* (signalements, sans compte),
-- qui vérifient les droits et les limites à chaque appel.

create schema if not exists carbu;
revoke all on schema carbu from public, anon, authenticated;

create table if not exists carbu.structures (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(trim(nom)) between 2 and 120),
  secteur text not null,
  responsable text not null check (length(trim(responsable)) between 2 and 120),
  email text not null,
  telephone text not null check (length(regexp_replace(telephone, '\D', '', 'g')) between 9 and 15),
  cree_le timestamptz not null default now()
);

create table if not exists carbu.membres (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  user_id uuid references auth.users on delete set null,
  nom text not null check (length(trim(nom)) between 2 and 120),
  role text not null check (role in ('patron', 'chef', 'mecanicien', 'comptable', 'conducteur')),
  permissions text[] not null default '{}'
    check (permissions <@ array['equipe', 'trajets', 'entretien', 'comptabilite']),
  retour_domicile boolean not null default false,
  actif boolean not null default true,
  code text unique,
  code_expire timestamptz,
  cree_le timestamptz not null default now()
);
create unique index if not exists membres_un_compte on carbu.membres (structure_id, user_id) where user_id is not null;
create index if not exists membres_user on carbu.membres (user_id);

create table if not exists carbu.depots (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 120),
  adresse text not null default '',
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  rayon_m int not null default 150 check (rayon_m between 50 and 2000),
  actif boolean not null default true
);
create index if not exists depots_structure on carbu.depots (structure_id);

create table if not exists carbu.vehicules (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  plaque text not null check (length(plaque) between 2 and 20),
  nom text not null default '',
  type text not null check (type in ('voiture', 'utilitaire', 'poids_lourd', 'deux_roues', 'engin')),
  carburant text not null,
  reservoir numeric(6, 1) not null check (reservoir between 1 and 3000),
  hauteur_m numeric(4, 2) check (hauteur_m between 0.5 and 6),
  tva_pct int not null default 80 check (tva_pct between 0 and 100),
  km int not null default 0 check (km between 0 and 5000000),
  actif boolean not null default true
);
create unique index if not exists vehicules_plaque on carbu.vehicules (structure_id, plaque) where actif;

create table if not exists carbu.attributions (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  vehicule_id uuid not null references carbu.vehicules on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  debut timestamptz not null default now(),
  fin timestamptz check (fin >= debut),
  en_pause boolean not null default false,
  km_debut int not null,
  km_fin int check (km_fin >= km_debut),
  demande_le timestamptz,
  demande_motif text
);
-- Un véhicule n'a qu'un seul responsable à la fois.
create unique index if not exists attributions_un_responsable on carbu.attributions (vehicule_id) where fin is null;
create index if not exists attributions_recherche on carbu.attributions (structure_id, vehicule_id, debut);

-- Journal : on ajoute des lignes, on ne les modifie jamais. Aucune coordonnée GPS n'y est gardée.
create table if not exists carbu.evenements (
  id bigint generated always as identity primary key,
  structure_id uuid not null references carbu.structures on delete cascade,
  vehicule_id uuid not null references carbu.vehicules on delete cascade,
  attribution_id uuid not null references carbu.attributions on delete cascade,
  type text not null,
  auteur_id uuid not null references carbu.membres on delete cascade,
  quand timestamptz not null default now(),
  detail text not null default ''
);
create index if not exists evenements_recherche on carbu.evenements (structure_id, quand desc);

create table if not exists carbu.messages (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  type text not null check (type in ('consigne', 'probleme')),
  de_membre uuid not null references carbu.membres on delete cascade,
  a_membre uuid references carbu.membres on delete cascade,
  vehicule_id uuid references carbu.vehicules on delete cascade,
  texte text not null check (length(trim(texte)) between 1 and 1000),
  cree_le timestamptz not null default now(),
  lu_le timestamptz,
  regle_le timestamptz
);
create index if not exists messages_structure on carbu.messages (structure_id, cree_le desc);

create table if not exists carbu.entretiens (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  vehicule_id uuid not null references carbu.vehicules on delete cascade,
  libelle text not null check (length(trim(libelle)) between 2 and 120),
  km int check (km between 0 and 5000000),
  le date,
  fait_le timestamptz,
  check (km is not null or le is not null)
);
create index if not exists entretiens_structure on carbu.entretiens (structure_id) where fait_le is null;

create table if not exists carbu.tickets (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  vehicule_id uuid not null references carbu.vehicules on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  quand timestamptz not null,
  station text not null default '',
  carburant text not null,
  litres numeric(7, 2) not null check (litres > 0 and litres <= 3000),
  montant numeric(8, 2) not null check (montant > 0 and montant <= 10000),
  km int check (km between 0 and 5000000),
  tva_pct int not null,
  a_verifier text[] not null default '{}',
  annule_le timestamptz,
  cree_le timestamptz not null default now()
);
-- La photo est à part : elle n'est lue que sur demande.
create table if not exists carbu.ticket_photos (
  ticket_id uuid primary key references carbu.tickets on delete cascade,
  image text not null check (length(image) <= 400000 and image ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'),
  cree_le timestamptz not null default now()
);
create index if not exists tickets_recherche on carbu.tickets (structure_id, quand desc);
create index if not exists tickets_vehicule on carbu.tickets (vehicule_id, quand);

-- Chantiers, clients ou tournées : pour savoir ce que coûte chacun.
create table if not exists carbu.projets (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  nom text not null check (length(trim(nom)) between 2 and 120),
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);
create index if not exists projets_structure on carbu.projets (structure_id);
-- La fiche du chantier : adresse (pour y aller), client, note.
alter table carbu.projets add column if not exists adresse text not null default '';
alter table carbu.projets add column if not exists client_id uuid;
alter table carbu.projets add column if not exists note text not null default '';
-- Accès d'un sous-traitant : un lien secret limité à ce chantier, que le responsable peut couper.
alter table carbu.projets add column if not exists lien text unique;
alter table carbu.projets add column if not exists lien_nom text not null default '';

-- Péage, parking, lavage, AdBlue : les dépenses qui ne sont pas du carburant.
create table if not exists carbu.frais (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  vehicule_id uuid not null references carbu.vehicules on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  projet_id uuid references carbu.projets on delete set null,
  type text not null check (type in ('peage', 'parking', 'lavage', 'adblue', 'autre')),
  quand timestamptz not null,
  montant numeric(8, 2) not null check (montant > 0 and montant <= 10000),
  tva numeric(8, 2) check (tva >= 0 and tva < montant), -- celle écrite sur le justificatif
  detail text not null default '',
  annule_le timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists frais_recherche on carbu.frais (structure_id, quand desc);

-- Échéances : contrôle technique, assurance, tachygraphe… s'ajoutent aux entretiens.
alter table carbu.entretiens add column if not exists type text not null default 'entretien'
  check (type in ('entretien', 'controle_technique', 'assurance', 'revision', 'tachygraphe', 'visite'));
alter table carbu.entretiens add column if not exists tous_les_mois int check (tous_les_mois between 1 and 120);
alter table carbu.entretiens add column if not exists tous_les_km int check (tous_les_km between 500 and 200000);

alter table carbu.vehicules add column if not exists etat_photos text not null default 'non'
  check (etat_photos in ('non', 'proposees', 'obligatoires'));
alter table carbu.tickets add column if not exists projet_id uuid references carbu.projets on delete set null;
alter table carbu.attributions add column if not exists projet_id uuid references carbu.projets on delete set null;
alter table carbu.attributions add column if not exists lieu_retour text not null default '';
alter table carbu.attributions add column if not exists litige_le timestamptz;
alter table carbu.attributions add column if not exists litige_motif text not null default '';

-- Réglages de l'entreprise, véhicules et entretien : colonnes ajoutées ensuite.
alter table carbu.structures add column if not exists regles text not null default '';
-- Les parties de l'application que l'entreprise affiche (chantiers, heures, stock…). Vide : le choix par défaut du métier.
alter table carbu.structures add column if not exists modules jsonb not null default '{}' check (jsonb_typeof(modules) = 'object');
alter table carbu.structures add column if not exists budget numeric(10, 2) check (budget > 0);
alter table carbu.structures add column if not exists pays text[] not null default '{}'; -- vide : aucun contrôle
alter table carbu.vehicules add column if not exists depot_id uuid references carbu.depots on delete set null;
alter table carbu.vehicules add column if not exists depot_le date;
alter table carbu.vehicules add column if not exists statut text not null default 'ok' check (statut in ('ok', 'panne', 'revision', 'hors_service'));
alter table carbu.vehicules add column if not exists note text not null default '';
alter table carbu.vehicules add column if not exists equipements text[] not null default '{}';
alter table carbu.vehicules add column if not exists contrat jsonb; -- location : debut, fin, loyer, km_debut, km
alter table carbu.attributions add column if not exists propre boolean;
alter table carbu.attributions add column if not exists niveaux text[] not null default '{}'; -- niveaux à refaire
alter table carbu.messages add column if not exists categorie text not null default '';
alter table carbu.entretiens add column if not exists cout numeric(9, 2) check (cout >= 0); -- prévu, puis payé
alter table carbu.tickets add column if not exists pays text not null default '';
alter table carbu.tickets add column if not exists corrections jsonb not null default '[]';
-- Factures : leur numéro, et pour l'entretien la TVA écrite dessus.
alter table carbu.tickets add column if not exists numero text not null default '';
alter table carbu.frais add column if not exists numero text not null default '';
alter table carbu.entretiens add column if not exists numero text not null default '';
alter table carbu.entretiens add column if not exists tva numeric(15, 3) check (tva >= 0);
-- Vignette Crit'Air, pneus et clés : pour les zones à faibles émissions, l'hiver et savoir où sont les clés.
alter table carbu.vehicules add column if not exists critair text check (critair in ('0', '1', '2', '3', '4', '5', 'aucune'));
alter table carbu.vehicules add column if not exists pneus text check (pneus in ('ete', 'hiver', 'quatre_saisons'));
alter table carbu.vehicules add column if not exists cles text not null default '';
alter table carbu.vehicules add column if not exists cles_le timestamptz;
-- Kilomètres personnels notés au retour, pour l'avantage en nature.
alter table carbu.attributions add column if not exists km_perso int check (km_perso >= 0);
-- Contrôle avant le départ : la liste vient de l'entreprise, le conducteur coche ce qui va et signale ce qui ne va pas.
alter table carbu.structures add column if not exists controle text[] not null default '{}';
alter table carbu.attributions add column if not exists controle jsonb;
-- Échéance qui revient en jours (téléchargement du chronotachygraphe : 90 jours au plus).
alter table carbu.entretiens add column if not exists tous_les_jours int check (tous_les_jours between 1 and 3650);
alter table carbu.entretiens drop constraint if exists entretiens_type_check;
alter table carbu.entretiens add constraint entretiens_type_check
  check (type in ('entretien', 'controle_technique', 'assurance', 'revision', 'tachygraphe', 'telechargement', 'visite'));

-- Missions du jour : clients à voir, livraisons, chantiers. Le chef les écrit, le conducteur coche.
create table if not exists carbu.missions (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  jour date not null,
  ordre int not null default 0,
  membre_id uuid references carbu.membres on delete set null,
  vehicule_id uuid references carbu.vehicules on delete set null,
  titre text not null check (length(trim(titre)) between 2 and 120),
  adresse text not null default '',
  detail text not null default '',
  heure text not null default '',
  fait_le timestamptz,
  fait_par uuid references carbu.membres on delete set null,
  note text not null default '',
  cree_le timestamptz not null default now()
);
create index if not exists missions_jour on carbu.missions (structure_id, jour);
alter table carbu.missions enable row level security;

-- Clients d'un loueur ou d'un garage. L'entreprise en est responsable ; nous ne faisons que les garder pour elle.
-- Le numéro de permis est gardé pour les clients d'une location seulement, sans aucune copie ni photo du permis.
create table if not exists carbu.clients (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  nom text not null check (length(trim(nom)) between 2 and 120),
  telephone text not null default '',
  email text not null default '',
  adresse text not null default '',
  permis text not null default '',
  permis_le date,
  note text not null default '',
  cree_le timestamptz not null default now(),
  vu_le timestamptz not null default now()
);
create index if not exists clients_structure on carbu.clients (structure_id, nom);
alter table carbu.clients enable row level security;
-- Le client accepte les rappels (contrôle technique, entretien). Il peut dire non à tout moment.
alter table carbu.clients add column if not exists rappels boolean not null default true;

-- Voitures des clients d'un garage : pour les rappels et l'historique.
create table if not exists carbu.voitures_clients (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  client_id uuid not null references carbu.clients on delete cascade,
  plaque text not null default '',
  nom text not null default '',
  ct_le date, -- prochain contrôle technique
  entretien_le date, -- prochain entretien
  entretien_km int check (entretien_km >= 0),
  note text not null default '',
  relance_le timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists voitures_clients_client on carbu.voitures_clients (client_id);
alter table carbu.voitures_clients enable row level security;


-- Contrat de location ou prêt d'un véhicule de courtoisie. Le client est recopié : le contrat signé ne change plus.
create table if not exists carbu.locations (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  numero int not null,
  type text not null default 'location' check (type in ('location', 'pret')),
  vehicule_id uuid not null references carbu.vehicules on delete cascade,
  client_id uuid references carbu.clients on delete set null,
  client jsonb not null,
  debut timestamptz not null,
  fin timestamptz not null check (fin > debut),
  prix numeric(10, 2) check (prix >= 0),
  caution numeric(10, 2) check (caution >= 0),
  km_inclus int check (km_inclus >= 0),
  prix_km numeric(8, 2) check (prix_km >= 0),
  prix_retard numeric(8, 2) check (prix_retard >= 0),
  prix_litre numeric(8, 2) check (prix_litre >= 0),
  conditions text not null default '',
  parti_le timestamptz,
  km_depart int,
  niveau_depart int check (niveau_depart between 0 and 8),
  permis_verifie boolean not null default false,
  signature_depart bytea,
  note_depart text not null default '',
  rendu_le timestamptz,
  km_retour int,
  niveau_retour int check (niveau_retour between 0 and 8),
  signature_retour bytea,
  note_retour text not null default '',
  frais jsonb not null default '[]',
  total_frais numeric(10, 2) not null default 0,
  caution_statut text not null default 'aucune' check (caution_statut in ('aucune', 'prise', 'rendue', 'retenue')),
  caution_retenue numeric(10, 2) check (caution_retenue >= 0),
  litige boolean not null default false,
  annule_le timestamptz,
  cree_par uuid references carbu.membres on delete set null,
  cree_le timestamptz not null default now(),
  unique (structure_id, numero)
);
create index if not exists locations_vehicule on carbu.locations (vehicule_id, debut);
create index if not exists locations_client on carbu.locations (client_id);
alter table carbu.locations enable row level security;

-- Trajets faits avec sa propre voiture, remboursés au barème kilométrique.
create table if not exists carbu.ik (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  jour date not null,
  km numeric(8, 1) not null check (km > 0 and km <= 5000),
  cv int not null check (cv between 1 and 60),
  electrique boolean not null default false,
  motif text not null default '',
  annule_le timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists ik_recherche on carbu.ik (structure_id, jour);
-- Recharge d'un véhicule de l'entreprise à la maison : le salarié a payé l'électricité.
create table if not exists carbu.recharges (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  vehicule_id uuid not null references carbu.vehicules on delete cascade,
  jour date not null,
  kwh numeric(8, 2) not null check (kwh > 0 and kwh <= 500),
  prix_kwh numeric(8, 4) not null check (prix_kwh > 0 and prix_kwh <= 10),
  annule_le timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists recharges_recherche on carbu.recharges (structure_id, jour);
alter table carbu.ik enable row level security;
alter table carbu.recharges enable row level security;
alter table carbu.frais drop constraint if exists frais_type_check;
alter table carbu.frais add constraint frais_type_check check (type in ('peage', 'parking', 'lavage', 'adblue', 'garage', 'repas', 'hotel', 'fournitures', 'autre'));
-- Repas d'équipe, hôtel, achats, autre : pas forcément de véhicule. « convives » : pour qui (les noms écrits librement).
alter table carbu.frais alter column vehicule_id drop not null;
alter table carbu.frais add column if not exists convives text not null default '';
-- Un véhicule que le responsable n'a pas encore enregistré : on garde la plaque écrite.
alter table carbu.frais add column if not exists plaque_libre text not null default '';

create table if not exists carbu.fournisseurs (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  type text not null check (type in ('garage', 'loueur', 'carte', 'assurance', 'autre')),
  nom text not null check (length(trim(nom)) between 2 and 120),
  telephone text not null default '',
  email text not null default ''
);
create index if not exists fournisseurs_structure on carbu.fournisseurs (structure_id);
alter table carbu.entretiens add column if not exists fournisseur_id uuid references carbu.fournisseurs on delete set null;

create table if not exists carbu.sinistres (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  vehicule_id uuid not null references carbu.vehicules on delete cascade,
  le date not null,
  detail text not null check (length(trim(detail)) between 2 and 300),
  cout numeric(10, 2) not null default 0 check (cout >= 0),
  franchise numeric(10, 2) not null default 0 check (franchise >= 0),
  clos boolean not null default false
);
create index if not exists sinistres_structure on carbu.sinistres (structure_id);

create table if not exists carbu.avances (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  le date not null default current_date,
  montant numeric(8, 2) not null check (montant <> 0 and abs(montant) <= 10000), -- négatif : remboursé
  detail text not null default ''
);
create index if not exists avances_structure on carbu.avances (structure_id);

-- Absences : les dates seulement. La raison (congé, maladie…) n'a pas sa place ici.
-- Monnaie de l'entreprise et taux de TVA. Un ticket garde le taux du jour où il a été noté.
alter table carbu.structures add column if not exists devise text not null default 'EUR' check (devise ~ '^[A-Z]{3}$');
alter table carbu.structures add column if not exists tva numeric(4, 2) not null default 20 check (tva between 0 and 40);
alter table carbu.tickets add column if not exists taux_tva numeric(4, 2) not null default 20;
-- Un plein vaut 60 000 francs CFA : les montants doivent pouvoir être grands. Trois décimales : le dinar tunisien.
alter table carbu.structures alter column budget type numeric(17, 3);
alter table carbu.tickets alter column montant type numeric(15, 3), drop constraint if exists tickets_montant_check;
alter table carbu.tickets add constraint tickets_montant_check check (montant > 0 and montant <= 1000000000);
alter table carbu.frais alter column montant type numeric(15, 3), alter column tva type numeric(15, 3), drop constraint if exists frais_montant_check;
alter table carbu.frais add constraint frais_montant_check check (montant > 0 and montant <= 1000000000);
alter table carbu.entretiens alter column cout type numeric(15, 3);
alter table carbu.sinistres alter column cout type numeric(15, 3), alter column franchise type numeric(15, 3);
alter table carbu.avances alter column montant type numeric(15, 3), drop constraint if exists avances_montant_check;
alter table carbu.avances add constraint avances_montant_check check (montant <> 0 and abs(montant) <= 1000000000);

create table if not exists carbu.absences (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  du date not null,
  au date not null check (au >= du)
);
create index if not exists absences_structure on carbu.absences (structure_id, au);
-- Congés demandés par le salarié depuis son téléphone. Les absences notées par le responsable sont acceptées d'office.
alter table carbu.absences add column if not exists statut text not null default 'acceptee' check (statut in ('demandee', 'acceptee', 'refusee'));

-- Heures de travail : début et fin de journée, touchés par le salarié. Aucune position n'est lue.
create table if not exists carbu.pointages (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  debut timestamptz not null default now(),
  fin timestamptz check (fin is null or fin > debut),
  pause_min int not null default 0 check (pause_min between 0 and 600),
  corrige_par uuid references carbu.membres on delete set null
);
create index if not exists pointages_structure on carbu.pointages (structure_id, debut desc);
-- Le chantier sur lequel la personne travaille (facultatif) : temps passé par chantier et par personne.
alter table carbu.pointages add column if not exists projet_id uuid references carbu.projets on delete set null;
alter table carbu.pointages enable row level security;

-- Papiers du véhicule, photos d'état des lieux et justificatifs de frais. Le contenu n'est lu que sur demande.
create table if not exists carbu.fichiers (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  vehicule_id uuid references carbu.vehicules on delete cascade,
  attribution_id uuid references carbu.attributions on delete cascade,
  frais_id uuid references carbu.frais on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  usage text not null check (usage in ('document', 'prise', 'retour', 'frais')),
  type text not null, -- document : carte_grise… ; état des lieux : avant, arriere…
  nom text not null default '',
  mime text not null check (mime in ('image/jpeg', 'application/pdf')),
  donnees bytea not null,
  taille int not null,
  cree_le timestamptz not null default now(),
  check (case usage when 'document' then vehicule_id is not null when 'frais' then frais_id is not null else attribution_id is not null end)
);
create unique index if not exists fichiers_etat on carbu.fichiers (attribution_id, usage, type) where attribution_id is not null;
create unique index if not exists fichiers_frais on carbu.fichiers (frais_id) where frais_id is not null;
create index if not exists fichiers_vehicule on carbu.fichiers (vehicule_id) where vehicule_id is not null;
create index if not exists fichiers_age on carbu.fichiers (cree_le);
create index if not exists fichiers_structure on carbu.fichiers (structure_id);

-- Dates de fin de validité seulement : aucune copie ni aucun numéro de permis.
create table if not exists carbu.habilitations (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  type text not null check (type in ('permis', 'fimo', 'carte_pro', 'carte_conducteur', 'adr', 'caces', 'autre')),
  expire_le date not null,
  unique (membre_id, type)
);

alter table carbu.habilitations drop constraint if exists habilitations_type_check;
alter table carbu.habilitations add constraint habilitations_type_check
  check (type in ('permis', 'fimo', 'carte_pro', 'carte_conducteur', 'telechargement_carte', 'adr', 'caces', 'aptitude', 'autre'));
create table if not exists carbu.reservations (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  vehicule_id uuid not null references carbu.vehicules on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  debut timestamptz not null,
  fin timestamptz not null check (fin > debut),
  cree_le timestamptz not null default now()
);
create index if not exists reservations_recherche on carbu.reservations (structure_id, fin);
-- Un salarié demande, le responsable accepte. Une demande ne bloque pas le véhicule.
alter table carbu.reservations add column if not exists statut text not null default 'acceptee' check (statut in ('demandee', 'acceptee'));
alter table carbu.reservations add column if not exists motif text not null default '';

create table if not exists carbu.materiel (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  type text not null check (type in ('cle', 'carte_carburant', 'badge', 'autre')),
  nom text not null default '',
  fin_numero text not null default '' check (fin_numero ~ '^[A-Z0-9]{0,4}$'), -- 4 derniers caractères au plus
  remis_le date not null default current_date,
  a_desactiver_le timestamptz,
  desactive_le timestamptz,
  rendu_le timestamptz
);
create index if not exists materiel_structure on carbu.materiel (structure_id);

-- Signalements des conducteurs, sans compte. Aucun texte libre : rien à modérer, et aucune donnée sur la personne.
-- « auteur » est un numéro tiré au hasard par le téléphone, gardé ici sous forme d'empreinte.
create table if not exists carbu.signalements (
  station text not null check (station ~ '^[A-Za-z0-9:_-]{1,40}$'),
  sujet text not null check (sujet in ('carburant', 'station', 'prix', 'adblue', 'carte')),
  objet text not null default '', -- le carburant ou la carte concernés
  auteur text not null,
  oui boolean not null, -- carburant : disponible ; station : ouverte ; adblue et carte : vrai
  prix numeric(12, 3) check (prix > 0 and prix < 1000000),
  devise text check (devise ~ '^[A-Z]{3}$'),
  quand timestamptz not null default now(),
  primary key (station, sujet, objet, auteur) -- une seule voix par personne, la dernière compte
);
create index if not exists signalements_quand on carbu.signalements (quand);
-- Compteurs contre les abus, effacés au bout d'un jour.
create table if not exists carbu.envois (
  cle text not null,
  heure timestamptz not null default date_trunc('hour', now()),
  n int not null default 1,
  primary key (cle, heure)
);
-- Clé secrète des empreintes : elle empêche de retrouver une adresse IP à partir de son empreinte.
create table if not exists carbu.secret (un boolean primary key default true check (un), sel text not null);
insert into carbu.secret (sel) values (gen_random_uuid()::text || gen_random_uuid()::text) on conflict do nothing;

-- Deuxième barrière : même si une table était exposée par erreur, rien ne sortirait.
do $$ declare t text; begin
  foreach t in array array['structures','membres','depots','vehicules','attributions','evenements','messages','entretiens','tickets','ticket_photos','projets','frais','fichiers','habilitations','reservations','materiel','fournisseurs','sinistres','avances','absences','signalements','envois','secret'] loop
    execute format('alter table carbu.%I enable row level security', t);
  end loop;
end $$;

create or replace function carbu.journal_fige() returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('carbu.purge', true), '') = 'oui' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  raise exception 'L''historique ne peut pas être modifié.';
end $$;
drop trigger if exists evenements_figes on carbu.evenements;
create trigger evenements_figes before update or delete on carbu.evenements
  for each row execute function carbu.journal_fige();

/* ------------------------------ Outils internes ----------------------------- */

-- Membre correspondant à la personne connectée, ou erreur.
create or replace function carbu.moi(p_structure uuid) returns carbu.membres
language plpgsql stable security definer set search_path = '' as $$
declare m carbu.membres;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  select * into m from carbu.membres
    where structure_id = p_structure and user_id = auth.uid() and actif;
  if not found then raise exception 'Vous n''avez pas accès à cette structure.'; end if;
  return m;
end $$;

create or replace function carbu.peut(m carbu.membres, p_droit text) returns boolean
language sql immutable set search_path = '' as $$
  select m.role = 'patron' or p_droit = any (m.permissions)
$$;

create or replace function carbu.exiger(p_structure uuid, p_droit text) returns carbu.membres
language plpgsql stable security definer set search_path = '' as $$
declare m carbu.membres := carbu.moi(p_structure);
begin
  if not carbu.peut(m, p_droit) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  return m;
end $$;

alter table carbu.messages add column if not exists hs boolean not null default false; -- « ne peut plus rouler »
alter table carbu.vehicules add column if not exists conso numeric(5, 1) check (conso between 1 and 150); -- notée par l'entreprise, aux 100 km
alter table carbu.vehicules add column if not exists carburant2 text; -- deuxième énergie : hybride rechargeable, GPL…
alter table carbu.vehicules alter column reservoir drop not null; -- facultatif : rien ne bloque s'il n'est pas connu

-- Atelier d'un garage : voitures de clients, à vendre ou à livrer. Tout est facultatif, sauf l'état.
create table if not exists carbu.atelier (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  statut text not null check (statut in ('a_voir', 'panne', 'devis', 'pieces', 'reparation', 'prete', 'a_vendre', 'vendue', 'a_livrer', 'livree')),
  fiche jsonb not null default '{}' check (length(fiche::text) <= 15000),
  par uuid references carbu.membres on delete set null,
  cree_le timestamptz not null default now(),
  maj timestamptz not null default now()
);
create index if not exists atelier_structure on carbu.atelier (structure_id, maj desc);
alter table carbu.atelier enable row level security;

-- Devis, factures et avoirs. Une facture émise ne change plus : on la corrige par un avoir.
-- L'application n'enregistre aucun paiement : elle n'est pas un logiciel de caisse.
alter table carbu.structures add column if not exists facturation jsonb not null default '{}';
create table if not exists carbu.ventes (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  type text not null check (type in ('devis', 'facture', 'avoir')),
  numero text, -- donné à l'émission, sans trou : D-2026-0001, F-2026-0001, A-2026-0001
  annee int,
  rang int,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'emis', 'accepte', 'refuse')),
  emis_le timestamptz,
  date_prestation date,
  echeance date,
  valable_jusqu date,
  client_id uuid references carbu.clients on delete set null,
  client jsonb not null default '{}',
  categorie text not null default 'PS' check (categorie in ('PS', 'LB', 'LBPS')),
  lignes jsonb not null default '[]' check (jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) <= 500),
  total_ht numeric(12, 2) not null default 0,
  total_tva numeric(12, 2) not null default 0,
  total_ttc numeric(12, 2) not null default 0,
  details jsonb not null default '{}', -- plaque, kilométrage, départ, arrivée…
  objet text not null default '',
  notes text not null default '',
  vendeur jsonb, -- recopié à l'émission : la facture garde l'identité du jour
  source_id uuid references carbu.ventes on delete set null, -- devis d'origine, ou facture corrigée par un avoir
  location_id uuid references carbu.locations on delete set null,
  signature bytea, -- « bon pour accord » du client sur un devis
  accepte_le timestamptz,
  cree_par uuid references carbu.membres on delete set null,
  cree_le timestamptz not null default now(),
  maj timestamptz not null default now(),
  unique (structure_id, type, annee, rang)
);
create index if not exists ventes_structure on carbu.ventes (structure_id, cree_le desc);
alter table carbu.ventes enable row level security;
-- Acompte, retenue de garantie, autoliquidation, TVA réduite, début et durée des travaux.
alter table carbu.ventes add column if not exists conditions jsonb not null default '{}';
-- Signature à distance : un lien secret envoyé au client, et le nom qu'il a écrit en répondant.
alter table carbu.ventes add column if not exists lien text unique;
alter table carbu.ventes add column if not exists reponse_nom text;

-- Les prix habituels de l'entreprise, pour remplir un devis en un clic.
create table if not exists carbu.prix (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  designation text not null,
  unite text not null default 'u',
  prix_ht numeric(14, 4) not null default 0,
  tva numeric(4, 1) not null default 20,
  cree_le timestamptz not null default now()
);
create index if not exists prix_structure on carbu.prix (structure_id, designation);
alter table carbu.prix enable row level security;

-- Modèles de devis : une salle de bain, une toiture… avec leurs lignes.
create table if not exists carbu.modeles (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  nom text not null check (length(trim(nom)) between 2 and 120),
  lignes jsonb not null default '[]' check (jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) <= 300),
  cree_le timestamptz not null default now()
);
create index if not exists modeles_structure on carbu.modeles (structure_id, nom);
alter table carbu.modeles enable row level security;

-- Les listes : tâches et matériaux d'un chantier, courses de l'équipe, contenu d'un véhicule, stock du dépôt, outils prêtés.
create table if not exists carbu.elements (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  sorte text not null check (sorte in ('tache', 'materiau', 'course', 'bord', 'stock', 'outil')),
  projet_id uuid references carbu.projets on delete cascade,
  vehicule_id uuid references carbu.vehicules on delete cascade,
  libelle text not null check (length(trim(libelle)) between 1 and 200),
  quantite numeric(12, 2),
  unite text not null default '',
  prix_ht numeric(12, 2),
  seuil numeric(12, 2), -- stock : prévenir sous cette quantité
  etat text not null default 'a_faire' check (etat in ('a_faire', 'fait', 'achete', 'pose')),
  membre_id uuid references carbu.membres on delete set null, -- outil : qui l'a
  depuis timestamptz,
  cree_par uuid references carbu.membres on delete set null,
  fait_par uuid references carbu.membres on delete set null,
  fait_le timestamptz,
  cree_le timestamptz not null default now()
);
alter table carbu.elements add column if not exists fait_nom text not null default ''; -- coché par un sous-traitant
create index if not exists elements_structure on carbu.elements (structure_id, sorte);
alter table carbu.elements enable row level security;

-- Bon d'intervention et procès-verbal de réception, signés par le client sur le téléphone.
create table if not exists carbu.rapports (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  projet_id uuid references carbu.projets on delete set null,
  sorte text not null check (sorte in ('bon', 'pv')),
  contenu jsonb not null default '{}' check (length(contenu::text) < 20000),
  signature bytea,
  signe_nom text not null default '',
  cree_par uuid references carbu.membres on delete set null,
  cree_le timestamptz not null default now()
);
create index if not exists rapports_structure on carbu.rapports (structure_id, cree_le desc);
alter table carbu.rapports enable row level security;

-- Photos du chantier (avant, pendant, après), pour le rapport photo envoyé au client.
create table if not exists carbu.photos_chantier (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  projet_id uuid not null references carbu.projets on delete cascade,
  membre_id uuid references carbu.membres on delete set null,
  moment text not null default 'pendant' check (moment in ('avant', 'pendant', 'apres')),
  legende text not null default '',
  donnees bytea not null,
  cree_le timestamptz not null default now()
);
create index if not exists photos_chantier_projet on carbu.photos_chantier (projet_id, cree_le);
alter table carbu.photos_chantier enable row level security;

/* ---------- Où est rangé chaque fichier : aujourd'hui dans la base, demain peut-être dans Cloudflare R2 ----------
   emplacement = 'base' : le contenu est dans la colonne de la table (donnees ou image), comme aujourd'hui.
   emplacement = 'r2'   : le contenu sera dans R2, au chemin « cle ». Rien n'utilise encore R2.
   La clé est préparée pour chaque fichier : identifiant_entreprise/annee/identifiant.ext, pour pouvoir tout copier
   un jour sans rien renommer, et tout effacer d'une entreprise d'un coup. */
create or replace function carbu.cle_fichier(p_structure uuid, p_id uuid, p_mime text, p_quand timestamptz) returns text
language sql immutable set search_path = '' as $$
  select p_structure::text || '/' || extract(year from p_quand at time zone 'UTC')::int::text || '/' || p_id::text
    || case when p_mime = 'application/pdf' then '.pdf' else '.jpg' end
$$;

alter table carbu.fichiers add column if not exists emplacement text not null default 'base' check (emplacement in ('base', 'r2'));
alter table carbu.fichiers add column if not exists cle text;
alter table carbu.fichiers alter column donnees drop not null;
alter table carbu.photos_chantier add column if not exists emplacement text not null default 'base' check (emplacement in ('base', 'r2'));
alter table carbu.photos_chantier add column if not exists cle text;
alter table carbu.photos_chantier alter column donnees drop not null;
alter table carbu.ticket_photos add column if not exists emplacement text not null default 'base' check (emplacement in ('base', 'r2'));
alter table carbu.ticket_photos add column if not exists cle text;
alter table carbu.ticket_photos alter column image drop not null;
do $$ begin
  -- Un fichier « base » a son contenu ; un fichier « r2 » a sa clé.
  if not exists (select 1 from pg_constraint where conname = 'fichiers_contenu') then
    alter table carbu.fichiers add constraint fichiers_contenu check ((emplacement = 'base' and donnees is not null) or (emplacement = 'r2' and cle is not null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'photos_chantier_contenu') then
    alter table carbu.photos_chantier add constraint photos_chantier_contenu check ((emplacement = 'base' and donnees is not null) or (emplacement = 'r2' and cle is not null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ticket_photos_contenu') then
    alter table carbu.ticket_photos add constraint ticket_photos_contenu check ((emplacement = 'base' and image is not null) or (emplacement = 'r2' and cle is not null));
  end if;
end $$;

-- La clé est écrite toute seule à chaque nouveau fichier.
create or replace function carbu.cle_nouveau_fichier() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.cle is null then
    if tg_table_name = 'ticket_photos' then
      new.cle := carbu.cle_fichier((select structure_id from carbu.tickets where id = new.ticket_id), new.ticket_id, 'image/jpeg', coalesce(new.cree_le, now()));
    elsif tg_table_name = 'photos_chantier' then
      new.cle := carbu.cle_fichier(new.structure_id, new.id, 'image/jpeg', coalesce(new.cree_le, now()));
    else
      new.cle := carbu.cle_fichier(new.structure_id, new.id, new.mime, coalesce(new.cree_le, now()));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists cle_fichier on carbu.fichiers;
create trigger cle_fichier before insert on carbu.fichiers for each row execute function carbu.cle_nouveau_fichier();
drop trigger if exists cle_fichier on carbu.photos_chantier;
create trigger cle_fichier before insert on carbu.photos_chantier for each row execute function carbu.cle_nouveau_fichier();
drop trigger if exists cle_fichier on carbu.ticket_photos;
create trigger cle_fichier before insert on carbu.ticket_photos for each row execute function carbu.cle_nouveau_fichier();
-- Un fichier effacé de la base alors qu'il est dans R2 : sa clé est notée, pour l'effacer aussi dans R2.
create table if not exists carbu.fichiers_a_effacer (
  cle text primary key,
  depuis timestamptz not null default now()
);
alter table carbu.fichiers_a_effacer enable row level security;
create or replace function carbu.noter_effacement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.emplacement = 'r2' and old.cle is not null then
    insert into carbu.fichiers_a_effacer (cle) values (old.cle) on conflict do nothing;
  end if;
  return old;
end $$;
drop trigger if exists effacer_r2 on carbu.fichiers;
create trigger effacer_r2 after delete on carbu.fichiers for each row execute function carbu.noter_effacement();
drop trigger if exists effacer_r2 on carbu.photos_chantier;
create trigger effacer_r2 after delete on carbu.photos_chantier for each row execute function carbu.noter_effacement();
drop trigger if exists effacer_r2 on carbu.ticket_photos;
create trigger effacer_r2 after delete on carbu.ticket_photos for each row execute function carbu.noter_effacement();
-- Les fichiers déjà là reçoivent aussi leur clé (une seule fois).
update carbu.fichiers set cle = carbu.cle_fichier(structure_id, id, mime, cree_le) where cle is null;
update carbu.photos_chantier set cle = carbu.cle_fichier(structure_id, id, 'image/jpeg', cree_le) where cle is null;
update carbu.ticket_photos p set cle = carbu.cle_fichier(t.structure_id, p.ticket_id, 'image/jpeg', p.cree_le) from carbu.tickets t where t.id = p.ticket_id and p.cle is null;

-- Rendez-vous à l'atelier.
create table if not exists carbu.rendez_vous (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  client_id uuid references carbu.clients on delete set null,
  voiture_id uuid references carbu.voitures_clients on delete set null,
  jour date not null,
  heure text not null default '',
  nom text not null default '',
  telephone text not null default '',
  voiture text not null default '',
  plaque text not null default '',
  travaux text not null default '',
  statut text not null default 'prevu' check (statut in ('prevu', 'arrive', 'annule')),
  atelier_id uuid references carbu.atelier on delete set null,
  cree_le timestamptz not null default now()
);
create index if not exists rendez_vous_jour on carbu.rendez_vous (structure_id, jour);
alter table carbu.rendez_vous enable row level security;

-- Une photo ou un PDF joint à un message, pour une seule personne.
alter table carbu.fichiers add column if not exists message_id uuid references carbu.messages on delete cascade;
create index if not exists fichiers_message on carbu.fichiers (message_id) where message_id is not null;
alter table carbu.fichiers drop constraint if exists fichiers_usage_check;
alter table carbu.fichiers add column if not exists location_id uuid references carbu.locations on delete cascade;
create index if not exists fichiers_location on carbu.fichiers (location_id) where location_id is not null;
alter table carbu.fichiers add constraint fichiers_usage_check check (usage in ('document', 'prise', 'retour', 'frais', 'message', 'loc_depart', 'loc_retour'));
alter table carbu.fichiers drop constraint if exists fichiers_check;
alter table carbu.fichiers add constraint fichiers_check check (
  case usage when 'document' then vehicule_id is not null when 'frais' then frais_id is not null when 'message' then message_id is not null
    when 'loc_depart' then location_id is not null when 'loc_retour' then location_id is not null else attribution_id is not null end);
create unique index if not exists fichiers_etat_location on carbu.fichiers (location_id, usage, type) where location_id is not null;

-- Téléphones qui ont accepté les notifications. L'adresse est donnée par le navigateur, chez Google, Apple, Mozilla ou Microsoft.
alter table carbu.messages add column if not exists pousse_le timestamptz;
create table if not exists carbu.appareils (
  endpoint text primary key check (length(endpoint) <= 1000),
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 40),
  langue text not null default 'fr',
  vu_le timestamptz not null default now()
);
create index if not exists appareils_personne on carbu.appareils (user_id);
alter table carbu.appareils enable row level security;

-- Données d'un particulier, gardées avec son compte quand il le demande. Les papiers du coffre-fort n'y sont jamais.
create table if not exists carbu.sauvegardes (
  user_id uuid primary key references auth.users on delete cascade,
  donnees text not null check (length(donnees) <= 2500000),
  version int not null default 1,
  maj timestamptz not null default now()
);
alter table carbu.sauvegardes enable row level security;

-- Plus grand montant accepté, pour arrêter les fautes de frappe.
create or replace function carbu.plafond(p_structure uuid) returns numeric language sql stable set search_path = '' as $$
  select case when devise in ('EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'NZD', 'SGD') then 10000 else 1000000000 end from carbu.structures where id = p_structure
$$;
-- Dès qu'un montant existe, changer de monnaie le rendrait faux.
create or replace function carbu.devise_fixe(p_structure uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from carbu.tickets where structure_id = p_structure) or exists (select 1 from carbu.frais where structure_id = p_structure)
    or exists (select 1 from carbu.avances where structure_id = p_structure) or exists (select 1 from carbu.sinistres where structure_id = p_structure)
    or exists (select 1 from carbu.entretiens where structure_id = p_structure and cout is not null)
    or exists (select 1 from carbu.vehicules where structure_id = p_structure and contrat->>'loyer' is not null)
$$;

create or replace function carbu.distance_m(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8
language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(least(1, sqrt(
    sin(radians(lat2 - lat1) / 2) ^ 2
    + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2)))
$$;

create or replace function carbu.noter(a carbu.attributions, p_type text, p_auteur uuid, p_detail text default '')
returns void language sql security definer set search_path = '' as $$
  insert into carbu.evenements (structure_id, vehicule_id, attribution_id, type, auteur_id, detail)
  values (a.structure_id, a.vehicule_id, a.id, p_type, p_auteur, coalesce(p_detail, ''))
$$;

-- Dépôt le plus proche et distance ; la position reçue n'est pas enregistrée.
create or replace function carbu.depot_proche(p_structure uuid, p_lat float8, p_lng float8,
  out nom text, out distance float8, out rayon int)
language sql stable security definer set search_path = '' as $$
  select d.nom, carbu.distance_m(d.lat, d.lng, p_lat, p_lng), d.rayon_m
  from carbu.depots d
  where d.structure_id = p_structure and d.actif and p_lat is not null and p_lng is not null
  order by carbu.distance_m(d.lat, d.lng, p_lat, p_lng) - d.rayon_m limit 1
$$;

create or replace function carbu.verifier_km(p_vehicule carbu.vehicules, p_km int) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_km is null then raise exception 'Indiquez le kilométrage.'; end if;
  if p_km < p_vehicule.km then
    raise exception 'Le kilométrage ne peut pas être inférieur au dernier relevé (% km).', p_vehicule.km;
  end if;
  if p_km > p_vehicule.km + 20000 and p_vehicule.km > 0 then
    raise exception 'Ce kilométrage semble trop élevé. Dernier relevé : % km.', p_vehicule.km;
  end if;
end $$;

/* ------------------------------ Fichiers ------------------------------------ */

-- Lit une photo ou un PDF envoyé par l'application ; le début du fichier doit correspondre à son type.
create or replace function carbu.decoder(p_fichier text, p_pdf boolean, out mime text, out donnees bytea)
language plpgsql immutable set search_path = '' as $$
begin
  mime := substring(p_fichier from '^data:(image/jpeg|application/pdf);base64,');
  if mime is null or length(p_fichier) > (case when mime = 'application/pdf' then 2800000 else 400000 end) or (mime = 'application/pdf' and not p_pdf) then
    raise exception 'Ce fichier ne peut pas être enregistré. Choisissez une photo%.', case when p_pdf then ' ou un PDF de moins de 2 Mo' else '' end;
  end if;
  begin
    donnees := decode(substr(p_fichier, length('data:;base64,') + length(mime) + 1), 'base64');
  exception when others then donnees := ''; end;
  if (mime = 'image/jpeg' and substr(donnees, 1, 2) <> '\xffd8') or (mime = 'application/pdf' and substr(donnees, 1, 5) <> '\x255044462d') then
    raise exception 'Ce fichier est abîmé. Choisissez-en un autre.';
  end if;
end $$;

-- 120 Mo par structure : la base est partagée entre toutes.
create or replace function carbu.verifier_place(p_structure uuid, p_taille int) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select coalesce(sum(taille), 0) from carbu.fichiers where structure_id = p_structure) + p_taille > 120 * 1024 * 1024 then
    raise exception 'L''espace réservé aux photos et aux papiers est plein. Retirez des papiers, ou passez l''état des lieux sur « Non ».';
  end if;
end $$;

-- Photos d'état des lieux : [{"vue": "avant", "image": "data:image/jpeg…"}].
create or replace function carbu.garder_etat(a carbu.attributions, p_usage text, p_photos jsonb, p_membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f jsonb; d record; v_regle text;
begin
  select etat_photos into v_regle from carbu.vehicules where id = a.vehicule_id;
  -- 12 photos (le tour du véhicule, l'intérieur, le coffre, le compteur) et jusqu'à 4 gros plans de dégâts.
  for f in select * from jsonb_array_elements(case when jsonb_typeof(p_photos) = 'array' then p_photos else '[]' end) limit 16 loop
    if coalesce(f->>'vue', '') not in ('avant', 'avant_gauche', 'gauche', 'arriere_gauche', 'arriere', 'arriere_droit', 'droite', 'avant_droit',
      'interieur', 'interieur_arriere', 'coffre', 'compteur', 'detail1', 'detail2', 'detail3', 'detail4') then raise exception 'Photo inconnue.'; end if;
    select * into d from carbu.decoder(f->>'image', false);
    perform carbu.verifier_place(a.structure_id, length(d.donnees));
    insert into carbu.fichiers (structure_id, attribution_id, membre_id, usage, type, mime, donnees, taille)
      values (a.structure_id, a.id, p_membre, p_usage, f->>'vue', d.mime, d.donnees, length(d.donnees))
      on conflict (attribution_id, usage, type) where attribution_id is not null do nothing; -- une photo prise n'est pas remplacée
  end loop;
  if v_regle = 'obligatoires' and (select count(*) from carbu.fichiers where attribution_id = a.id and usage = p_usage and type not like 'detail%') < 12 then
    raise exception 'Prenez les 12 photos du véhicule.';
  end if;
end $$;

create or replace function carbu.verifier_projet(p_structure uuid, p_projet uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_projet is not null and not exists (select 1 from carbu.projets where id = p_projet and structure_id = p_structure) then
    raise exception 'Ce chantier ou ce client n''existe plus.';
  end if;
end $$;

-- Cartes et badges d'une personne qui s'en va.
create or replace function carbu.signaler_depart(p_membre uuid) returns void
language sql security definer set search_path = '' as $$
  update carbu.materiel set a_desactiver_le = coalesce(a_desactiver_le, now())
    where membre_id = p_membre and rendu_le is null and desactive_le is null and type in ('carte_carburant', 'badge')
$$;

/* ------------------------------ Comptes et accès ---------------------------- */

create or replace function public.pro_mes_espaces() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'nom', s.nom) order by s.cree_le), '[]')
  from carbu.membres m join carbu.structures s on s.id = m.structure_id
  where m.user_id = auth.uid() and m.actif
$$;

drop function if exists public.pro_creer_structure(text, text, text, text);
create or replace function public.pro_creer_structure(p_nom text, p_secteur text, p_responsable text, p_telephone text, p_devise text default 'EUR')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_email text;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Indiquez le nom de la structure.'; end if;
  if length(trim(coalesce(p_responsable, ''))) < 2 then raise exception 'Indiquez le nom du responsable.'; end if;
  if length(regexp_replace(coalesce(p_telephone, ''), '\D', '', 'g')) not between 9 and 15 then
    raise exception 'Indiquez un numéro de téléphone valide.';
  end if;
  if coalesce(p_devise, '') !~ '^[A-Z]{3}$' then raise exception 'Choisissez la monnaie.'; end if;
  -- Le métier : un de la liste, ou celui que la personne écrit elle-même (« Paysagiste »…).
  if length(trim(coalesce(p_secteur, ''))) < 2 or length(p_secteur) > 60 then raise exception 'Indiquez votre métier.'; end if;
  if (select count(*) from carbu.membres where user_id = auth.uid() and role = 'patron') >= 5 then
    raise exception 'Un compte peut gérer 5 structures au maximum.';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into carbu.structures (nom, secteur, responsable, email, telephone, devise, tva)
    values (trim(p_nom), trim(p_secteur), trim(p_responsable), coalesce(v_email, ''), trim(p_telephone), p_devise, case when p_devise = 'EUR' then 20 else 0 end) returning id into v_id;
  insert into carbu.membres (structure_id, user_id, nom, role) values (v_id, auth.uid(), trim(p_responsable), 'patron');
  return v_id;
end $$;

create or replace function public.pro_inviter(p_structure uuid, p_nom text, p_role text, p_permissions text[], p_domicile boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  moi carbu.membres := carbu.exiger(p_structure, 'equipe');
  -- Alphabet sans caractères ambigus ; 12 caractères, soit environ 59 bits.
  a constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text := ''; o bytea := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex');
begin
  if p_role not in ('chef', 'mecanicien', 'comptable', 'conducteur') then raise exception 'Rôle inconnu.'; end if;
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Indiquez le nom de la personne.'; end if;
  -- Personne ne peut donner un droit qu'il n'a pas.
  if moi.role <> 'patron' and not (coalesce(p_permissions, '{}') <@ moi.permissions) then
    raise exception 'Vous ne pouvez pas donner un droit que vous n''avez pas.';
  end if;
  -- Octets 6 et 8 d'un UUID v4 : en partie fixes, donc ignorés.
  for i in 0..15 loop
    continue when i in (6, 8) or length(v_code) = 12;
    v_code := v_code || substr(a, get_byte(o, i) % 31 + 1, 1);
  end loop;
  insert into carbu.membres (structure_id, nom, role, permissions, retour_domicile, code, code_expire)
    values (p_structure, trim(p_nom), p_role, coalesce(p_permissions, '{}'), coalesce(p_domicile, false), v_code, now() + interval '7 days');
  return v_code;
end $$;

create or replace function public.pro_voir_invitation(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('structure', s.nom, 'nom', m.nom)
  from carbu.membres m join carbu.structures s on s.id = m.structure_id
  where m.code = upper(trim(p_code)) and m.code_expire > now() and m.actif and m.user_id is null
$$;

create or replace function public.pro_accepter_invitation(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m carbu.membres;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  select * into m from carbu.membres
    where code = upper(trim(p_code)) and code_expire > now() and actif and user_id is null for update;
  if not found then raise exception 'Cette invitation n''est plus valable. Demandez un nouveau lien.'; end if;
  if exists (select 1 from carbu.membres where structure_id = m.structure_id and user_id = auth.uid() and actif) then
    raise exception 'Vous faites déjà partie de cette équipe.';
  end if;
  -- Une personne retirée puis réinvitée : son ancienne fiche garde l'historique, sans le compte.
  update carbu.membres set user_id = null where structure_id = m.structure_id and user_id = auth.uid();
  update carbu.membres set user_id = auth.uid(), code = null, code_expire = null where id = m.id;
  return m.structure_id;
end $$;

create or replace function public.pro_modifier_membre(p_membre uuid, p_permissions text[], p_domicile boolean, p_actif boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v carbu.membres; moi carbu.membres;
begin
  select * into v from carbu.membres where id = p_membre;
  moi := carbu.exiger(v.structure_id, 'equipe');
  if v.role = 'patron' then raise exception 'Le compte du responsable ne peut pas être modifié.'; end if;
  if v.id = moi.id then raise exception 'Vous ne pouvez pas modifier vos propres droits.'; end if;
  if moi.role <> 'patron' and not (coalesce(p_permissions, '{}') <@ moi.permissions and v.permissions <@ moi.permissions) then
    raise exception 'Vous ne pouvez pas changer un droit que vous n''avez pas.';
  end if;
  if not p_actif and exists (select 1 from carbu.attributions where membre_id = v.id and fin is null) then
    raise exception 'Cette personne a encore un véhicule. Clôturez d''abord son trajet.';
  end if;
  update carbu.membres set permissions = coalesce(p_permissions, '{}'), retour_domicile = p_domicile, actif = p_actif,
    code = case when p_actif then code end where id = v.id;
  if not p_actif then
    perform carbu.signaler_depart(v.id);
    delete from carbu.reservations where membre_id = v.id and fin > now();
    delete from carbu.habilitations where membre_id = v.id;
  end if;
end $$;

/* ------------------------------ Dépôts et véhicules ------------------------- */

create or replace function public.pro_enregistrer_depot(p_structure uuid, p_id uuid, p_nom text, p_adresse text,
  p_lat float8, p_lng float8, p_rayon int, p_actif boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform carbu.exiger(p_structure, 'equipe');
  if length(trim(coalesce(p_nom, ''))) < 1 then raise exception 'Donnez un nom au dépôt.'; end if;
  if p_lat is null or p_lng is null then raise exception 'Indiquez où se trouve le dépôt.'; end if;
  if p_rayon not between 50 and 2000 then raise exception 'Le rayon doit être entre 50 et 2 000 mètres.'; end if;
  if p_id is null then
    insert into carbu.depots (structure_id, nom, adresse, lat, lng, rayon_m)
      values (p_structure, trim(p_nom), trim(coalesce(p_adresse, '')), p_lat, p_lng, p_rayon);
  else
    update carbu.depots set nom = trim(p_nom), adresse = trim(coalesce(p_adresse, '')), lat = p_lat, lng = p_lng,
      rayon_m = p_rayon, actif = p_actif where id = p_id and structure_id = p_structure;
  end if;
end $$;

drop function if exists public.pro_enregistrer_vehicule(uuid, uuid, text, text, text, text, numeric, numeric, int, int, boolean);
drop function if exists public.pro_enregistrer_vehicule(uuid, uuid, text, text, text, text, numeric, numeric, int, int, boolean, text);
drop function if exists public.pro_enregistrer_vehicule(uuid, uuid, text, text, text, text, numeric, numeric, int, int, boolean, text, text);
create or replace function public.pro_enregistrer_vehicule(p_structure uuid, p_id uuid, p_plaque text, p_nom text, p_type text,
  p_carburant text, p_reservoir numeric, p_hauteur numeric, p_tva int, p_km int, p_actif boolean, p_etat text default 'non', p_carburant2 text default null,
  p_critair text default null, p_pneus text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_plaque text := upper(regexp_replace(coalesce(p_plaque, ''), '\s', '', 'g'));
  v_deux text := nullif(nullif(left(trim(p_carburant2), 20), ''), p_carburant);
begin
  perform carbu.exiger(p_structure, 'equipe');
  if length(v_plaque) < 2 then raise exception 'Indiquez la plaque ou un numéro.'; end if;
  if p_reservoir not between 1 and 3000 then raise exception 'La capacité du réservoir doit être entre 1 et 3 000 litres.'; end if;
  if p_hauteur is not null and p_hauteur not between 0.5 and 6 then raise exception 'La hauteur doit être entre 0,5 et 6 mètres.'; end if;
  if p_km not between 0 and 5000000 then raise exception 'Indiquez le kilométrage actuel.'; end if;
  if p_critair not in ('0', '1', '2', '3', '4', '5', 'aucune') then raise exception 'Choisissez la vignette Crit''Air.'; end if;
  if p_pneus not in ('ete', 'hiver', 'quatre_saisons') then raise exception 'Choisissez les pneus.'; end if;
  if p_id is null then
    insert into carbu.vehicules (structure_id, plaque, nom, type, carburant, reservoir, hauteur_m, tva_pct, km, etat_photos, carburant2, critair, pneus)
      values (p_structure, v_plaque, trim(coalesce(p_nom, '')), p_type, p_carburant, p_reservoir, p_hauteur, p_tva, coalesce(p_km, 0), p_etat, v_deux, p_critair, p_pneus);
  else
    if not p_actif and exists (select 1 from carbu.attributions where vehicule_id = p_id and fin is null) then
      raise exception 'Ce véhicule est en cours d''utilisation. Clôturez d''abord le trajet.';
    end if;
    update carbu.vehicules set plaque = v_plaque, nom = trim(coalesce(p_nom, '')), type = p_type, carburant = p_carburant, carburant2 = v_deux,
      reservoir = p_reservoir, hauteur_m = p_hauteur, tva_pct = p_tva, km = coalesce(p_km, km), actif = p_actif, etat_photos = p_etat, critair = p_critair, pneus = p_pneus
      where id = p_id and structure_id = p_structure;
  end if;
exception when unique_violation then raise exception 'Cette plaque est déjà enregistrée.';
end $$;

/* ------------------------------ Cycle du conducteur ------------------------- */

create or replace function carbu.attribuer(p_vehicule uuid, p_membre uuid, p_km int, p_auteur uuid, p_type text, p_detail text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v carbu.vehicules; a carbu.attributions;
begin
  select * into v from carbu.vehicules where id = p_vehicule and actif for update;
  if not found then raise exception 'Véhicule introuvable.'; end if;
  perform carbu.verifier_km(v, p_km);
  if exists (select 1 from carbu.locations where vehicule_id = v.id and parti_le is not null and rendu_le is null and annule_le is null) then
    raise exception 'Ce véhicule est chez un client. Faites d''abord le retour de la location.';
  end if;
  insert into carbu.attributions (structure_id, vehicule_id, membre_id, km_debut)
    values (v.structure_id, v.id, p_membre, p_km) returning * into a;
  update carbu.vehicules set km = p_km where id = v.id;
  perform carbu.noter(a, p_type, p_auteur, p_detail);
  return a.id;
exception when unique_violation then raise exception 'Ce véhicule est déjà pris par quelqu''un.';
end $$;

drop function if exists public.pro_prendre(uuid, int, float8, float8);
drop function if exists public.pro_prendre(uuid, int, float8, float8, uuid, jsonb);
create or replace function public.pro_prendre(p_vehicule uuid, p_km int, p_lat float8, p_lng float8, p_projet uuid default null, p_photos jsonb default null,
  p_controle jsonb default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres; d record; v_id uuid; a carbu.attributions; v_fin timestamptz;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  moi := carbu.moi(v_structure);
  select * into d from carbu.depot_proche(v_structure, p_lat, p_lng);
  perform carbu.verifier_projet(v_structure, p_projet);
  if exists (select 1 from carbu.vehicules where id = p_vehicule and statut in ('panne', 'hors_service')) then
    raise exception 'Ce véhicule est noté en panne ou hors service. Voyez avec votre responsable.';
  end if;
  select fin into v_fin from carbu.reservations
    where vehicule_id = p_vehicule and membre_id <> moi.id and statut = 'acceptee' and debut <= now() and fin > now() limit 1;
  if found then
    raise exception 'Ce véhicule est réservé pour quelqu''un d''autre jusqu''au % à %.',
      to_char(v_fin at time zone 'Europe/Paris', 'DD/MM'), to_char(v_fin at time zone 'Europe/Paris', 'HH24:MI');
  end if;
  v_id := carbu.attribuer(p_vehicule, moi.id, p_km, moi.id, 'prise', p_km || ' km' || case
    when p_lat is null then ', position non disponible'
    when d.nom is null then ''
    when d.distance <= d.rayon + 50 then ', dépôt ' || d.nom
    else ', hors dépôt' end || coalesce((select ', ' || nom from carbu.projets where id = p_projet), ''));
  update carbu.attributions set projet_id = p_projet, controle = carbu.controle_depart(v_structure, p_controle) where id = v_id returning * into a;
  perform carbu.garder_etat(a, 'prise', p_photos, moi.id);
  -- Un point qui ne va pas devient un problème signalé, visible par l'entretien.
  if jsonb_array_length(coalesce(a.controle->'ko', '[]')) > 0 then
    insert into carbu.messages (structure_id, type, de_membre, vehicule_id, texte, categorie)
      values (v_structure, 'probleme', moi.id, p_vehicule,
        left('Contrôle avant départ : ' || (select string_agg(x, ', ') from jsonb_array_elements_text(a.controle->'ko') x)
          || coalesce(nullif(' — ' || trim(a.controle->>'note'), ' — '), ''), 1000), 'controle');
  end if;
  return v_id;
end $$;

create or replace function public.pro_attribuer(p_vehicule uuid, p_membre uuid, p_km int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres; m carbu.membres;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  moi := carbu.exiger(v_structure, 'trajets');
  select * into m from carbu.membres where id = p_membre and structure_id = v_structure and actif;
  if not found then raise exception 'Personne introuvable dans l''équipe.'; end if;
  return carbu.attribuer(p_vehicule, m.id, p_km, moi.id, 'attribution', p_km || ' km, à distance');
end $$;

create or replace function carbu.mon_trajet(p_attribution uuid, out a carbu.attributions, out moi carbu.membres)
language plpgsql security definer set search_path = '' as $$
begin
  select * into a from carbu.attributions where id = p_attribution for update;
  moi := carbu.moi(a.structure_id);
  if a.membre_id <> moi.id then raise exception 'Ce trajet n''est pas le vôtre.'; end if;
  if a.fin is not null then raise exception 'Ce trajet est déjà terminé.'; end if;
end $$;

create or replace function public.pro_pause(p_attribution uuid, p_en_pause boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  select * into t from carbu.mon_trajet(p_attribution);
  if (t.a).en_pause = p_en_pause then return; end if;
  update carbu.attributions set en_pause = p_en_pause where id = p_attribution;
  perform carbu.noter(t.a, case when p_en_pause then 'pause' else 'reprise' end, (t.moi).id);
end $$;

drop function if exists carbu.terminer(carbu.attributions, int, text, uuid, text);
create or replace function carbu.terminer(a carbu.attributions, p_km int, p_type text, p_auteur uuid, p_detail text, p_lieu text)
returns void language plpgsql security definer set search_path = '' as $$
declare v carbu.vehicules;
begin
  select * into v from carbu.vehicules where id = a.vehicule_id for update;
  perform carbu.verifier_km(v, p_km);
  update carbu.attributions set fin = greatest(clock_timestamp(), debut), km_fin = p_km, en_pause = false, demande_le = null, lieu_retour = p_lieu where id = a.id;
  update carbu.vehicules set km = p_km where id = v.id;
  perform carbu.noter(a, p_type, p_auteur, p_detail);
end $$;

drop function if exists public.pro_deposer(uuid, int, float8, float8, float8, boolean);
drop function if exists public.pro_deposer(uuid, int, float8, float8, float8, boolean, jsonb);
drop function if exists public.pro_deposer(uuid, int, float8, float8, float8, boolean, jsonb, boolean, text[]);
create or replace function public.pro_deposer(p_attribution uuid, p_km int, p_lat float8, p_lng float8, p_precision float8, p_domicile boolean, p_photos jsonb default null,
  p_propre boolean default null, p_niveaux text[] default '{}', p_km_perso int default null, p_cles text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare t record; d record;
begin
  select * into t from carbu.mon_trajet(p_attribution);
  if not (coalesce(p_niveaux, '{}') <@ array['huile', 'refroidissement', 'adblue', 'lave_glace']) then raise exception 'Niveau inconnu.'; end if;
  if p_km_perso < 0 or p_km_perso > p_km - (t.a).km_debut then raise exception 'Les kilomètres personnels dépassent ceux du trajet.'; end if;
  update carbu.attributions set propre = p_propre, niveaux = coalesce(p_niveaux, '{}'), km_perso = p_km_perso where id = p_attribution;
  if trim(coalesce(p_cles, '')) <> '' then
    update carbu.vehicules set cles = left(trim(p_cles), 80), cles_le = now() where id = (t.a).vehicule_id;
  end if;
  if p_domicile then
    if not (t.moi).retour_domicile then raise exception 'Le retour au domicile n''est pas autorisé pour vous.'; end if;
    perform carbu.terminer(t.a, p_km, 'depot', (t.moi).id, p_km || ' km, retour au domicile', 'Chez le conducteur');
    perform carbu.garder_etat(t.a, 'retour', p_photos, (t.moi).id);
    return;
  end if;
  if p_lat is null or p_lng is null then raise exception 'Position introuvable. Demandez la clôture à votre responsable.'; end if;
  select * into d from carbu.depot_proche((t.a).structure_id, p_lat, p_lng);
  if d.nom is null then raise exception 'Aucun dépôt n''est enregistré. Demandez la clôture à votre responsable.'; end if;
  -- On tolère l'imprécision annoncée par le téléphone, 100 m au plus.
  if d.distance > d.rayon + least(greatest(coalesce(p_precision, 0), 0), 100) then
    raise exception 'Vous êtes à % du dépôt « % ». Rapprochez-vous, ou demandez la clôture à votre responsable.',
      case when d.distance < 1000 then round(d.distance) || ' m' else replace(round((d.distance / 1000)::numeric, 1)::text, '.', ',') || ' km' end, d.nom;
  end if;
  perform carbu.terminer(t.a, p_km, 'depot', (t.moi).id, p_km || ' km, dépôt ' || d.nom, d.nom);
  perform carbu.garder_etat(t.a, 'retour', p_photos, (t.moi).id);
end $$;

-- Photos de prise faites après coup, quand le véhicule a été attribué à distance.
create or replace function public.pro_photos_prise(p_attribution uuid, p_photos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  select * into t from carbu.mon_trajet(p_attribution);
  perform carbu.garder_etat(t.a, 'prise', p_photos, (t.moi).id);
end $$;

-- Arrivée chez un client, intervention, livraison : une ligne de plus dans le journal, à l'heure du serveur.
create or replace function public.pro_etape(p_attribution uuid, p_texte text) returns void
language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  select * into t from carbu.mon_trajet(p_attribution);
  if length(trim(coalesce(p_texte, ''))) < 2 then raise exception 'Décrivez l''étape.'; end if;
  perform carbu.noter(t.a, 'etape', (t.moi).id, left(trim(p_texte), 300));
end $$;

-- Un litige garde les photos et le trajet jusqu'à sa fermeture.
create or replace function public.pro_litige(p_attribution uuid, p_ouvert boolean, p_motif text) returns void
language plpgsql security definer set search_path = '' as $$
declare a carbu.attributions; moi carbu.membres;
begin
  select * into a from carbu.attributions where id = p_attribution for update;
  moi := carbu.exiger(a.structure_id, 'trajets');
  if p_ouvert = (a.litige_le is not null) then return; end if;
  if p_ouvert and length(trim(coalesce(p_motif, ''))) < 2 then raise exception 'Indiquez la raison du litige.'; end if;
  update carbu.attributions set litige_le = case when p_ouvert then now() end, litige_motif = case when p_ouvert then left(trim(p_motif), 300) else '' end where id = a.id;
  perform carbu.noter(a, case when p_ouvert then 'litige' else 'litige_fin' end, moi.id, case when p_ouvert then left(trim(p_motif), 300) else '' end);
end $$;

create or replace function public.pro_demander_cloture(p_attribution uuid, p_motif text)
returns void language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  select * into t from carbu.mon_trajet(p_attribution);
  update carbu.attributions set demande_le = now(), demande_motif = left(trim(coalesce(p_motif, '')), 300) where id = p_attribution;
  perform carbu.noter(t.a, 'demande', (t.moi).id, left(trim(coalesce(p_motif, '')), 300));
end $$;

create or replace function public.pro_cloturer(p_attribution uuid, p_km int, p_motif text)
returns void language plpgsql security definer set search_path = '' as $$
declare a carbu.attributions; moi carbu.membres;
begin
  select * into a from carbu.attributions where id = p_attribution for update;
  moi := carbu.exiger(a.structure_id, 'trajets');
  if a.fin is not null then raise exception 'Ce trajet est déjà terminé.'; end if;
  perform carbu.terminer(a, p_km, 'cloture', moi.id,
    p_km || ' km, à distance' || coalesce(', ' || nullif(left(trim(p_motif), 300), ''), ''), 'Clôturé à distance');
end $$;

create or replace function public.pro_qui_conduisait(p_vehicule uuid, p_quand timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  perform carbu.exiger(v_structure, 'trajets');
  -- Un véhicule loué : c'est le locataire qu'il faut désigner.
  if exists (select 1 from carbu.locations where vehicule_id = p_vehicule and annule_le is null and parti_le <= p_quand and coalesce(rendu_le, 'infinity') > p_quand) then
    return (select jsonb_build_object('nom', l.client->>'nom', 'debut', l.parti_le, 'fin', l.rendu_le, 'km_debut', l.km_depart, 'km_fin', l.km_retour,
        'locataire', true, 'adresse', l.client->>'adresse', 'telephone', l.client->>'telephone', 'permis', l.client->>'permis', 'contrat', l.numero)
      from carbu.locations l where l.vehicule_id = p_vehicule and l.annule_le is null and l.parti_le <= p_quand and coalesce(l.rendu_le, 'infinity') > p_quand
      order by l.parti_le desc limit 1);
  end if;
  return (select jsonb_build_object('nom', m.nom, 'debut', a.debut, 'fin', a.fin, 'km_debut', a.km_debut, 'km_fin', a.km_fin)
    from carbu.attributions a join carbu.membres m on m.id = a.membre_id
    where a.vehicule_id = p_vehicule and a.debut <= p_quand and (a.fin is null or a.fin > p_quand)
    order by a.debut desc limit 1);
end $$;

/* ------------------------------ Messages et entretien ----------------------- */

drop function if exists public.pro_message(uuid, text, uuid, uuid, text);
drop function if exists public.pro_message(uuid, text, uuid, uuid, text, text);
drop function if exists public.pro_message(uuid, text, uuid, uuid, text, text, boolean);
create or replace function public.pro_message(p_structure uuid, p_type text, p_a uuid, p_vehicule uuid, p_texte text, p_categorie text default '', p_hs boolean default false,
  p_fichier text default null, p_nom_fichier text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); d record; v_id uuid;
begin
  if length(trim(coalesce(p_texte, ''))) < 1 then raise exception 'Écrivez un message.'; end if;
  -- Sans destinataire, un message va au responsable.
  if p_type = 'consigne' and p_a is null then
    select id into p_a from carbu.membres where structure_id = p_structure and role = 'patron' and actif and id <> moi.id order by cree_le limit 1;
  end if;
  if p_vehicule is not null and not exists (select 1 from carbu.vehicules where id = p_vehicule and structure_id = p_structure) then
    raise exception 'Véhicule introuvable.';
  end if;
  if p_type = 'consigne' then
    -- Chacun peut écrire au responsable, et répondre à qui lui a écrit.
    if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'equipe')
        or exists (select 1 from carbu.membres where id = p_a and structure_id = p_structure and role = 'patron')
        or exists (select 1 from carbu.messages where structure_id = p_structure and de_membre = p_a and a_membre = moi.id)) then
      raise exception 'Vous n''avez pas le droit de faire cette action.';
    end if;
    if not exists (select 1 from carbu.membres where id = p_a and structure_id = p_structure and actif) then
      raise exception 'Choisissez à qui envoyer le message.';
    end if;
  end if;
  insert into carbu.messages (structure_id, type, de_membre, a_membre, vehicule_id, texte, categorie, hs)
    values (p_structure, p_type, moi.id, case when p_type = 'consigne' then p_a end, p_vehicule, left(trim(p_texte), 1000), left(coalesce(p_categorie, ''), 30),
      p_type = 'probleme' and p_vehicule is not null and coalesce(p_hs, false)) returning id into v_id;
  if p_fichier is not null then
    select * into d from carbu.decoder(p_fichier, true);
    perform carbu.verifier_place(p_structure, length(d.donnees));
    insert into carbu.fichiers (structure_id, message_id, membre_id, usage, type, nom, mime, donnees, taille)
      values (p_structure, v_id, moi.id, 'message', 'joint', left(trim(coalesce(p_nom_fichier, '')), 80), d.mime, d.donnees, length(d.donnees));
  end if;
  -- Toute l'équipe peut mettre un véhicule hors service : mieux vaut un arrêt de trop qu'un accident.
  if p_type = 'probleme' and p_hs then update carbu.vehicules set statut = 'hors_service' where id = p_vehicule; end if;
end $$;

-- Enregistre ce téléphone pour les notifications. Seuls les services connus des navigateurs sont acceptés.
create or replace function public.pro_appareil(p_endpoint text, p_p256dh text, p_auth text, p_langue text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if p_endpoint !~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/' then raise exception 'Ce navigateur ne peut pas recevoir de notifications.'; end if;
  insert into carbu.appareils (endpoint, user_id, p256dh, auth, langue) values (p_endpoint, auth.uid(), p_p256dh, p_auth, left(p_langue, 5))
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, langue = excluded.langue, vu_le = now();
  delete from carbu.appareils where user_id = auth.uid() and endpoint not in (select endpoint from carbu.appareils where user_id = auth.uid() order by vu_le desc limit 5);
end $$;

create or replace function public.pro_appareil_retirer(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from carbu.appareils where endpoint = p_endpoint and user_id = auth.uid() $$;

-- Téléphones à prévenir pour les messages que je viens d'envoyer. Chaque message ne compte qu'une fois.
create or replace function public.pro_a_prevenir(p_structure uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); r jsonb;
begin
  with g as (
    update carbu.messages set pousse_le = now() where structure_id = p_structure and de_membre = moi.id and pousse_le is null and cree_le > now() - interval '10 minutes' returning *
  )
  select coalesce(jsonb_agg(distinct jsonb_build_object('endpoint', a.endpoint, 'p256dh', a.p256dh, 'auth', a.auth, 'langue', a.langue, 'type', g.type, 'de', moi.nom)), '[]') into r
    from g join carbu.membres m on m.structure_id = p_structure and m.actif and m.id <> moi.id
      and (m.id = g.a_membre or (g.type = 'probleme' and (carbu.peut(m, 'trajets') or carbu.peut(m, 'entretien'))))
    join carbu.appareils a on a.user_id = m.user_id and a.vu_le > now() - interval '90 days';
  return r;
end $$;

create or replace function public.pro_message_lu(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g carbu.messages; moi carbu.membres;
begin
  select * into g from carbu.messages where id = p_message;
  moi := carbu.moi(g.structure_id);
  if g.a_membre is distinct from moi.id then raise exception 'Ce message ne vous est pas adressé.'; end if;
  update carbu.messages set lu_le = coalesce(lu_le, now()) where id = g.id;
end $$;

create or replace function public.pro_probleme_regle(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g carbu.messages;
begin
  select * into g from carbu.messages where id = p_message and type = 'probleme';
  perform carbu.exiger(g.structure_id, 'entretien');
  update carbu.messages set regle_le = coalesce(regle_le, now()) where id = g.id;
  -- Le véhicule revient en service quand le dernier signalement « hors service » est réglé.
  if g.hs and g.regle_le is null and not exists (select 1 from carbu.messages where vehicule_id = g.vehicule_id and hs and regle_le is null) then
    update carbu.vehicules set statut = 'ok' where id = g.vehicule_id and statut = 'hors_service';
  end if;
end $$;

drop function if exists public.pro_entretien(uuid, text, int, date);
drop function if exists public.pro_entretien(uuid, text, int, date, text, int);
drop function if exists public.pro_entretien(uuid, text, int, date, text, int, numeric);
create or replace function public.pro_entretien(p_vehicule uuid, p_libelle text, p_km int, p_le date, p_type text default 'entretien', p_mois int default null, p_cout numeric default null,
  p_jours int default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  perform carbu.exiger(v_structure, 'entretien');
  if length(trim(coalesce(p_libelle, ''))) < 2 then raise exception 'Indiquez l''entretien à prévoir.'; end if;
  if p_km is null and p_le is null then raise exception 'Indiquez un kilométrage ou une date.'; end if;
  insert into carbu.entretiens (structure_id, vehicule_id, libelle, km, le, type, tous_les_mois, cout, tous_les_jours)
    values (v_structure, p_vehicule, trim(p_libelle), p_km, p_le, p_type, p_mois, p_cout, p_jours);
end $$;

-- Rappel qui peut revenir tous les X km (vidange tous les 20 000 km, par exemple).
create or replace function public.pro_rappel(p_vehicule uuid, p_libelle text, p_km int, p_le date, p_type text default 'entretien', p_mois int default null, p_cout numeric default null,
  p_jours int default null, p_tous_km int default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  perform carbu.exiger(v_structure, 'entretien');
  if length(trim(coalesce(p_libelle, ''))) < 2 then raise exception 'Indiquez l''entretien à prévoir.'; end if;
  if p_km is null and p_le is null then raise exception 'Indiquez un kilométrage ou une date.'; end if;
  if p_tous_km is not null and p_tous_km not between 500 and 200000 then raise exception 'Indiquez un nombre de kilomètres entre 500 et 200 000.'; end if;
  insert into carbu.entretiens (structure_id, vehicule_id, libelle, km, le, type, tous_les_mois, cout, tous_les_jours, tous_les_km)
    values (v_structure, p_vehicule, trim(p_libelle), p_km, p_le, p_type, p_mois, p_cout, p_jours, p_tous_km);
end $$;

-- « C'est fait » : la prochaine échéance est créée en même temps si une date ou un kilométrage est donné.
drop function if exists public.pro_entretien_fait(uuid);
drop function if exists public.pro_entretien_fait(uuid, date, int);
drop function if exists public.pro_entretien_fait(uuid, date, int, numeric, uuid);
create or replace function public.pro_entretien_fait(p_entretien uuid, p_le date default null, p_km int default null, p_cout numeric default null, p_fournisseur uuid default null,
  p_numero text default '', p_fait date default null, p_tva numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e carbu.entretiens;
begin
  select * into e from carbu.entretiens where id = p_entretien for update;
  perform carbu.exiger(e.structure_id, 'entretien');
  if e.fait_le is not null then return; end if;
  if p_le <= current_date then raise exception 'La prochaine date doit être dans le futur.'; end if;
  if p_fournisseur is not null and not exists (select 1 from carbu.fournisseurs where id = p_fournisseur and structure_id = e.structure_id) then raise exception 'Fournisseur introuvable.'; end if;
  if p_fait > current_date + 1 then raise exception 'La date du justificatif n''est pas valable.'; end if;
  if p_tva < 0 or p_tva >= p_cout or (p_tva is not null and p_cout is null) then raise exception 'La TVA doit être plus petite que le montant.'; end if;
  -- Midi : la date de la facture reste la même dans tous les fuseaux.
  update carbu.entretiens set fait_le = least(now(), coalesce(p_fait + time '12:00', now())), cout = p_cout, fournisseur_id = p_fournisseur,
    numero = left(trim(coalesce(p_numero, '')), 40), tva = p_tva where id = e.id;
  if p_le is not null or p_km is not null or e.tous_les_km is not null then
    insert into carbu.entretiens (structure_id, vehicule_id, libelle, km, le, type, tous_les_mois, cout, tous_les_jours, tous_les_km)
      values (e.structure_id, e.vehicule_id, e.libelle,
        -- Tous les X km : le prochain est au kilométrage d'aujourd'hui plus X.
        coalesce(p_km, case when e.tous_les_km is not null then (select km from carbu.vehicules where id = e.vehicule_id) + e.tous_les_km end),
        p_le, e.type, e.tous_les_mois, coalesce(p_cout, e.cout), e.tous_les_jours, e.tous_les_km);
  end if;
end $$;

/* ------------------------------ Papiers du véhicule ------------------------- */

create or replace function public.pro_document(p_vehicule uuid, p_type text, p_nom text, p_fichier text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres; d record;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule and actif;
  moi := carbu.exiger(v_structure, 'equipe');
  if p_type not in ('carte_grise', 'assurance', 'location', 'controle_technique', 'autre') then raise exception 'Choisissez le type de papier.'; end if;
  if (select count(*) from carbu.fichiers where vehicule_id = p_vehicule and usage = 'document') >= 12 then
    raise exception 'Un véhicule peut avoir 12 papiers au maximum.';
  end if;
  select * into d from carbu.decoder(p_fichier, true);
  perform carbu.verifier_place(v_structure, length(d.donnees));
  insert into carbu.fichiers (structure_id, vehicule_id, membre_id, usage, type, nom, mime, donnees, taille)
    values (v_structure, p_vehicule, moi.id, 'document', p_type, left(trim(coalesce(p_nom, '')), 80), d.mime, d.donnees, length(d.donnees));
end $$;

create or replace function public.pro_supprimer_document(p_fichier uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f_structure uuid;
begin
  select structure_id into f_structure from carbu.fichiers where id = p_fichier and usage = 'document';
  perform carbu.exiger(f_structure, 'equipe');
  delete from carbu.fichiers where id = p_fichier;
end $$;

-- Qui voit quoi : les papiers pour qui a le véhicule en main, les frais pour leur auteur et la comptabilité,
-- l'état des lieux pour le conducteur concerné et les responsables des trajets.
create or replace function public.pro_fichier(p_fichier uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare f carbu.fichiers; moi carbu.membres; ok boolean;
begin
  select * into f from carbu.fichiers where id = p_fichier;
  moi := carbu.moi(f.structure_id);
  ok := case f.usage
    when 'document' then carbu.peut(moi, 'equipe') or carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien')
      or exists (select 1 from carbu.attributions where vehicule_id = f.vehicule_id and membre_id = moi.id and fin is null)
    when 'frais' then carbu.peut(moi, 'comptabilite') or exists (select 1 from carbu.frais where id = f.frais_id and membre_id = moi.id)
    -- Un fichier envoyé à quelqu'un n'est visible que par lui et par son auteur.
    when 'message' then exists (select 1 from carbu.messages where id = f.message_id and (a_membre = moi.id or de_membre = moi.id or (type = 'probleme' and (carbu.peut(moi, 'entretien') or carbu.peut(moi, 'trajets')))))
    else carbu.peut(moi, 'trajets') or exists (select 1 from carbu.attributions where id = f.attribution_id and membre_id = moi.id) end;
  if not ok then raise exception 'Vous n''avez pas le droit de voir ce fichier.'; end if;
  if f.emplacement <> 'base' then raise exception 'Ce fichier n''est pas disponible pour le moment.'; end if;
  return 'data:' || f.mime || ';base64,' || replace(encode(f.donnees, 'base64'), E'\n', '');
end $$;

/* ------------------------------ Équipe : validités et matériel --------------- */

create or replace function public.pro_habilitation(p_membre uuid, p_type text, p_expire date) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.membres where id = p_membre and actif;
  perform carbu.exiger(v_structure, 'equipe');
  if p_expire is null then
    delete from carbu.habilitations where membre_id = p_membre and type = p_type;
  else
    if p_expire not between date '2000-01-01' and current_date + 365 * 30 then raise exception 'Cette date n''est pas valable.'; end if;
    insert into carbu.habilitations (structure_id, membre_id, type, expire_le) values (v_structure, p_membre, p_type, p_expire)
      on conflict (membre_id, type) do update set expire_le = excluded.expire_le;
  end if;
end $$;

create or replace function public.pro_materiel(p_membre uuid, p_type text, p_nom text, p_fin text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; v_fin text := upper(regexp_replace(coalesce(p_fin, ''), '\s', '', 'g'));
begin
  select structure_id into v_structure from carbu.membres where id = p_membre and actif;
  perform carbu.exiger(v_structure, 'equipe');
  if v_fin !~ '^[A-Z0-9]{0,4}$' or coalesce(p_nom, '') ~ '(\d[ -]?){9,}' then
    raise exception 'N''écrivez jamais un numéro de carte entier : les 4 derniers chiffres suffisent.';
  end if;
  insert into carbu.materiel (structure_id, membre_id, type, nom, fin_numero) values (v_structure, p_membre, p_type, left(trim(coalesce(p_nom, '')), 80), v_fin);
end $$;

create or replace function public.pro_materiel_statut(p_materiel uuid, p_statut text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.materiel where id = p_materiel;
  perform carbu.exiger(v_structure, 'equipe');
  if p_statut not in ('remis', 'a_desactiver', 'desactive', 'rendu') then raise exception 'Statut inconnu.'; end if;
  update carbu.materiel set
    a_desactiver_le = case p_statut when 'remis' then null when 'a_desactiver' then now() else a_desactiver_le end,
    desactive_le = case p_statut when 'desactive' then now() else null end,
    rendu_le = case p_statut when 'rendu' then now() else null end
    where id = p_materiel;
end $$;

-- En cas de départ ou de vol : toutes les cartes et tous les badges d'un coup.
create or replace function public.pro_depart(p_membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.membres where id = p_membre;
  perform carbu.exiger(v_structure, 'equipe');
  perform carbu.signaler_depart(p_membre);
end $$;

/* ------------------------------ Chantiers et réservations ------------------- */

create or replace function public.pro_projet(p_structure uuid, p_id uuid, p_nom text, p_actif boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Donnez un nom au chantier, au client ou à la tournée.'; end if;
  if p_id is null then
    if (select count(*) from carbu.projets where structure_id = p_structure and actif) >= 200 then raise exception 'Vous avez déjà 200 chantiers ou clients actifs. Terminez-en un.'; end if;
    insert into carbu.projets (structure_id, nom) values (p_structure, left(trim(p_nom), 120));
  else
    update carbu.projets set nom = left(trim(p_nom), 120), actif = p_actif where id = p_id and structure_id = p_structure;
  end if;
end $$;

-- Un chantier qui ressemble à un ancien : même client et même note, tâches et matériaux remis « à faire ». L'adresse reste à écrire.
create or replace function public.pro_dupliquer_chantier(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p carbu.projets; moi carbu.membres; v_id uuid;
begin
  select * into p from carbu.projets where id = p_id;
  if not found then raise exception 'Ce chantier n''existe plus.'; end if;
  moi := carbu.moi(p.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  if (select count(*) from carbu.projets where structure_id = p.structure_id and actif) >= 200 then raise exception 'Vous avez déjà 200 chantiers ou clients actifs. Terminez-en un.'; end if;
  if (select count(*) from carbu.elements where structure_id = p.structure_id) + (select count(*) from carbu.elements where projet_id = p.id and sorte in ('tache', 'materiau')) > 5000 then
    raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.';
  end if;
  insert into carbu.projets (structure_id, nom, client_id, note) values (p.structure_id, left(p.nom || ' (copie)', 120), p.client_id, p.note) returning id into v_id;
  insert into carbu.elements (structure_id, sorte, projet_id, libelle, quantite, unite, prix_ht, cree_par)
    select structure_id, sorte, v_id, libelle, quantite, unite, prix_ht, moi.id from carbu.elements where projet_id = p.id and sorte in ('tache', 'materiau') order by cree_le;
  return v_id;
end $$;

create or replace function public.pro_reserver(p_vehicule uuid, p_membre uuid, p_debut timestamptz, p_fin timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; r record;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule and actif for update;
  perform carbu.exiger(v_structure, 'trajets');
  if not exists (select 1 from carbu.membres where id = p_membre and structure_id = v_structure and actif) then raise exception 'Choisissez la personne.'; end if;
  if p_debut is null or p_fin is null or p_fin <= p_debut then raise exception 'La fin doit être après le début.'; end if;
  if p_fin <= now() then raise exception 'Cette réservation est déjà passée.'; end if;
  if p_fin > p_debut + interval '92 days' or p_debut > now() + interval '18 months' then raise exception 'Une réservation dure 3 mois au maximum.'; end if;
  perform carbu.verifier_reservation(p_vehicule, p_debut, p_fin, null);
  insert into carbu.reservations (structure_id, vehicule_id, membre_id, debut, fin) values (v_structure, p_vehicule, p_membre, p_debut, p_fin);
end $$;

-- Le véhicule est-il libre ? Les demandes en attente ne comptent pas, les locations à des clients si.
create or replace function carbu.verifier_reservation(p_vehicule uuid, p_debut timestamptz, p_fin timestamptz, p_sauf uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare r record;
begin
  select m.nom into r from carbu.reservations x join carbu.membres m on m.id = x.membre_id
    where x.vehicule_id = p_vehicule and x.statut = 'acceptee' and x.id is distinct from p_sauf and x.debut < p_fin and x.fin > p_debut order by x.debut limit 1;
  if found then raise exception 'Ce véhicule est déjà réservé pour % sur cette période.', r.nom; end if;
  if exists (select 1 from carbu.locations l where l.vehicule_id = p_vehicule and l.annule_le is null
      and tstzrange(l.debut, coalesce(l.rendu_le, case when l.parti_le is not null then greatest(l.fin, now()) else l.fin end)) && tstzrange(p_debut, p_fin)) then
    raise exception 'Ce véhicule est loué à un client sur cette période.';
  end if;
end $$;

-- Un membre de l'équipe demande un véhicule. Le responsable est prévenu par un message.
create or replace function public.pro_demander_reservation(p_vehicule uuid, p_debut timestamptz, p_fin timestamptz, p_motif text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.vehicules; moi carbu.membres; v_chef uuid;
begin
  select * into v from carbu.vehicules where id = p_vehicule and actif;
  if not found then raise exception 'Véhicule introuvable.'; end if;
  moi := carbu.moi(v.structure_id);
  if p_debut is null or p_fin is null or p_fin <= p_debut then raise exception 'La fin doit être après le début.'; end if;
  if p_fin <= now() then raise exception 'Cette réservation est déjà passée.'; end if;
  if p_fin > p_debut + interval '92 days' or p_debut > now() + interval '18 months' then raise exception 'Une réservation dure 3 mois au maximum.'; end if;
  if (select count(*) from carbu.reservations where membre_id = moi.id and statut = 'demandee' and fin > now()) >= 10 then
    raise exception 'Vous avez déjà 10 demandes en attente.';
  end if;
  perform carbu.verifier_reservation(p_vehicule, p_debut, p_fin, null);
  insert into carbu.reservations (structure_id, vehicule_id, membre_id, debut, fin, statut, motif)
    values (v.structure_id, v.id, moi.id, p_debut, p_fin, case when carbu.peut(moi, 'trajets') then 'acceptee' else 'demandee' end, left(trim(coalesce(p_motif, '')), 200));
  if not carbu.peut(moi, 'trajets') then
    select id into v_chef from carbu.membres where structure_id = v.structure_id and actif and id <> moi.id and (role = 'patron' or 'trajets' = any (permissions))
      order by role = 'patron' desc, cree_le limit 1;
    if v_chef is not null then
      insert into carbu.messages (structure_id, type, de_membre, a_membre, vehicule_id, texte, categorie)
        values (v.structure_id, 'consigne', moi.id, v_chef, v.id, left('Demande de réservation : ' || coalesce(nullif(v.nom, ''), v.plaque) || ', du '
          || to_char(p_debut at time zone 'Europe/Paris', 'DD/MM HH24:MI') || ' au ' || to_char(p_fin at time zone 'Europe/Paris', 'DD/MM HH24:MI')
          || coalesce(nullif(' — ' || trim(p_motif), ' — '), ''), 1000), 'reservation');
    end if;
  end if;
end $$;

-- Le responsable accepte ou refuse. La personne reçoit la réponse par message.
create or replace function public.pro_repondre_reservation(p_reservation uuid, p_accepte boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r carbu.reservations; moi carbu.membres; v_nom text;
begin
  select * into r from carbu.reservations where id = p_reservation for update;
  if not found then raise exception 'Cette demande n''existe plus.'; end if;
  moi := carbu.exiger(r.structure_id, 'trajets');
  if r.statut <> 'demandee' then raise exception 'Cette demande est déjà traitée.'; end if;
  select coalesce(nullif(nom, ''), plaque) into v_nom from carbu.vehicules where id = r.vehicule_id;
  if p_accepte then
    perform carbu.verifier_reservation(r.vehicule_id, r.debut, r.fin, r.id);
    update carbu.reservations set statut = 'acceptee' where id = r.id;
  else
    delete from carbu.reservations where id = r.id;
  end if;
  insert into carbu.messages (structure_id, type, de_membre, a_membre, vehicule_id, texte, categorie)
    values (r.structure_id, 'consigne', moi.id, r.membre_id, r.vehicule_id,
      case when p_accepte then 'Réservation acceptée : ' else 'Réservation refusée : ' end || v_nom || ', du '
        || to_char(r.debut at time zone 'Europe/Paris', 'DD/MM HH24:MI') || ' au ' || to_char(r.fin at time zone 'Europe/Paris', 'DD/MM HH24:MI'), 'reservation');
end $$;

create or replace function public.pro_annuler_reservation(p_reservation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.reservations where id = p_reservation;
  -- Chacun peut annuler sa propre réservation ou sa demande.
  if not exists (select 1 from carbu.reservations where id = p_reservation and membre_id = (carbu.moi(v_structure)).id) then
    perform carbu.exiger(v_structure, 'trajets');
  end if;
  delete from carbu.reservations where id = p_reservation;
end $$;

/* ------------------------------ Autres frais -------------------------------- */

drop function if exists public.pro_frais(uuid, text, timestamptz, numeric, numeric, text, uuid, text);
drop function if exists public.pro_frais(uuid, text, timestamptz, numeric, numeric, text, uuid, text, text);
drop function if exists public.pro_frais(uuid, text, timestamptz, numeric, numeric, text, uuid, text, text, uuid, text);
create or replace function public.pro_frais(p_vehicule uuid, p_type text, p_quand timestamptz, p_montant numeric, p_tva numeric, p_detail text,
  p_projet uuid default null, p_photo text default null, p_numero text default '', p_structure uuid default null, p_convives text default '', p_plaque text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres; v_id uuid; d record;
begin
  if p_vehicule is not null then
    select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
    if p_structure is not null and v_structure is distinct from p_structure then raise exception 'Ce véhicule n''est pas dans cette équipe.'; end if;
  else
    v_structure := p_structure;
  end if;
  moi := carbu.moi(v_structure);
  if p_type not in ('peage', 'parking', 'lavage', 'adblue', 'garage', 'repas', 'hotel', 'fournitures', 'autre') then raise exception 'Choisissez le type de frais.'; end if;
  if p_vehicule is null and length(regexp_replace(coalesce(p_plaque, ''), '[^A-Za-z0-9]', '', 'g')) < 4 and p_type in ('peage', 'parking', 'lavage', 'adblue', 'garage') then raise exception 'Choisissez le véhicule.'; end if;
  if p_type = 'autre' and length(trim(coalesce(p_detail, ''))) < 2 then raise exception 'Écrivez ce que c''est.'; end if;
  if p_quand is null or p_quand > now() + interval '5 minutes' then raise exception 'La date du justificatif n''est pas valable.'; end if;
  if p_montant is null or p_montant <= 0 or p_montant > carbu.plafond(v_structure) then raise exception 'Indiquez le montant payé.'; end if;
  if p_tva < 0 or p_tva >= p_montant then raise exception 'La TVA doit être plus petite que le montant.'; end if;
  perform carbu.verifier_projet(v_structure, p_projet);
  insert into carbu.frais (structure_id, vehicule_id, membre_id, projet_id, type, quand, montant, tva, detail, numero, convives, plaque_libre)
    values (v_structure, p_vehicule, moi.id, p_projet, p_type, p_quand, p_montant, p_tva, left(trim(coalesce(p_detail, '')), 120), left(trim(coalesce(p_numero, '')), 40),
      case when p_type in ('repas', 'hotel', 'fournitures', 'autre') then left(trim(coalesce(p_convives, '')), 300) else '' end,
      case when p_vehicule is null then upper(left(trim(coalesce(p_plaque, '')), 20)) else '' end) returning id into v_id;
  if p_photo is not null then
    select * into d from carbu.decoder(p_photo, false);
    perform carbu.verifier_place(v_structure, length(d.donnees));
    insert into carbu.fichiers (structure_id, frais_id, membre_id, usage, type, mime, donnees, taille)
      values (v_structure, v_id, moi.id, 'frais', p_type, d.mime, d.donnees, length(d.donnees));
  end if;
end $$;

create or replace function public.pro_annuler_frais(p_frais uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.frais where id = p_frais;
  perform carbu.exiger(v_structure, 'comptabilite');
  update carbu.frais set annule_le = coalesce(annule_le, now()) where id = p_frais;
end $$;

/* ------------------------------ Tickets de carburant ------------------------ */

-- Anciennes versions, sans photo puis sans chantier.
drop function if exists public.pro_ticket(uuid, timestamptz, text, text, numeric, numeric, int, text);
drop function if exists public.pro_ticket(uuid, timestamptz, text, text, numeric, numeric, int, text, uuid);
drop function if exists public.pro_ticket(uuid, timestamptz, text, text, numeric, numeric, int);

drop function if exists public.pro_ticket(uuid, timestamptz, text, text, numeric, numeric, int, text, uuid, text);
create or replace function public.pro_ticket(p_vehicule uuid, p_quand timestamptz, p_station text, p_carburant text,
  p_litres numeric, p_montant numeric, p_km int, p_photo text default null, p_projet uuid default null, p_pays text default '', p_numero text default '')
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  v carbu.vehicules; moi carbu.membres; prec carbu.tickets; w text[] := '{}'; conso numeric; moyenne numeric; n int; v_id uuid;
begin
  select * into v from carbu.vehicules where id = p_vehicule for update;
  moi := carbu.moi(v.structure_id);
  perform carbu.verifier_projet(v.structure_id, p_projet);
  if p_photo is not null and (length(p_photo) > 400000 or p_photo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then
    raise exception 'Cette photo ne peut pas être enregistrée.';
  end if;
  if p_quand is null or p_quand > now() + interval '5 minutes' then raise exception 'La date du ticket n''est pas valable.'; end if;
  if p_litres is null or p_litres <= 0 or p_litres > 3000 then raise exception 'Indiquez le nombre de litres.'; end if;
  if p_montant is null or p_montant <= 0 or p_montant > carbu.plafond(v.structure_id) then raise exception 'Indiquez le montant payé.'; end if;

  select * into prec from carbu.tickets
    where vehicule_id = v.id and annule_le is null and quand < p_quand order by quand desc limit 1;

  if p_km < prec.km then
    w := w || format('Kilométrage inférieur au précédent (%s km)', prec.km);
  elsif p_km - prec.km > 1200 * greatest(1, extract(epoch from p_quand - prec.quand) / 86400) then
    w := w || format('Kilométrage incohérent : %s km depuis le plein précédent', p_km - prec.km);
  end if;
  if p_pays <> '' and exists (select 1 from carbu.structures where id = v.structure_id and pays <> '{}' and not (p_pays = any (pays))) then
    w := w || format('Plein hors des pays autorisés (%s)', p_pays);
  end if;
  if exists (select 1 from carbu.absences where membre_id = moi.id and statut = 'acceptee' and (p_quand at time zone 'Europe/Paris')::date between du and au) then
    w := w || 'Conducteur noté absent ce jour-là'::text;
  end if;
  -- Le réservoir noté est celui du premier carburant.
  if p_litres > v.reservoir * 1.05 and (v.carburant2 is null or p_carburant = v.carburant) then
    w := w || format(case when v.carburant = 'Électrique' then 'Plus d''énergie que la batterie (%s kWh)' else 'Plus de litres que le réservoir (%s L)' end,
      replace(trim_scale(v.reservoir)::text, '.', ','));
  end if;
  if p_carburant <> v.carburant and p_carburant is distinct from v.carburant2 then
    w := w || format('%s au lieu de %s', p_carburant, v.carburant);
  end if;
  if not exists (select 1 from carbu.attributions a where a.vehicule_id = v.id
      and a.debut <= p_quand + interval '15 minutes' and (a.fin is null or a.fin >= p_quand - interval '15 minutes')) then
    w := w || 'Personne n''avait pris le véhicule à ce moment'::text;
  end if;
  -- Faire le plein et recharger le même jour est normal avec deux énergies.
  if prec.id is not null and p_quand - prec.quand < interval '24 hours' and (v.carburant2 is null or prec.carburant = p_carburant)
      and (p_km is null or prec.km is null or p_km - prec.km < 150) then
    w := w || 'Deux pleins en moins de 24 h et 150 km'::text;
  end if;
  -- Avec deux énergies, les litres seuls ne disent pas la consommation.
  if v.carburant2 is null and prec.km is not null and p_km > prec.km + 50 then
    conso := p_litres * 100 / (p_km - prec.km);
    select count(*), sum(litres) * 100 / nullif(sum(ecart), 0) into n, moyenne from (
      select litres, km - lag(km) over (order by quand) as ecart from carbu.tickets
      where vehicule_id = v.id and annule_le is null and km is not null and quand < p_quand
    ) t where ecart > 50;
    -- Tant qu'il y a peu de pleins, la consommation notée par l'entreprise sert de repère.
    if n < 3 then moyenne := v.conso; end if;
    if conso > moyenne * 1.4 then
      w := w || format('Consommation élevée : %s %s/100 km au lieu de %s',
        replace(round(conso, 1)::text, '.', ','), case when v.carburant = 'Électrique' then 'kWh' else 'L' end, replace(round(moyenne, 1)::text, '.', ','));
    end if;
  end if;

  insert into carbu.tickets (structure_id, vehicule_id, membre_id, quand, station, carburant, litres, montant, km, tva_pct, a_verifier, projet_id, pays, numero, taux_tva)
    values (v.structure_id, v.id, moi.id, p_quand, left(trim(coalesce(p_station, '')), 120), p_carburant, p_litres, p_montant, p_km, v.tva_pct, w, p_projet, left(upper(coalesce(p_pays, '')), 2), left(trim(coalesce(p_numero, '')), 40), (select tva from carbu.structures where id = v.structure_id))
    returning id into v_id;
  if p_photo is not null then insert into carbu.ticket_photos (ticket_id, image) values (v_id, p_photo); end if;
  -- Le conducteur n'est pas informé des points à vérifier : seule la comptabilité les voit.
  return case when carbu.peut(moi, 'comptabilite') then w else '{}' end;
end $$;

-- La comptabilité voit toutes les photos, chacun voit les siennes.
create or replace function public.pro_photo(p_ticket uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare t carbu.tickets; moi carbu.membres;
begin
  select * into t from carbu.tickets where id = p_ticket;
  moi := carbu.moi(t.structure_id);
  if t.membre_id <> moi.id and not carbu.peut(moi, 'comptabilite') then
    raise exception 'Vous n''avez pas le droit de voir cette photo.';
  end if;
  if exists (select 1 from carbu.ticket_photos where ticket_id = t.id and emplacement <> 'base') then raise exception 'Ce fichier n''est pas disponible pour le moment.'; end if;
  return (select image from carbu.ticket_photos where ticket_id = t.id);
end $$;

create or replace function public.pro_annuler_ticket(p_ticket uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t carbu.tickets;
begin
  select * into t from carbu.tickets where id = p_ticket;
  perform carbu.exiger(t.structure_id, 'comptabilite');
  update carbu.tickets set annule_le = coalesce(annule_le, now()) where id = t.id;
end $$;

/* ------------------------------ Lecture ------------------------------------- */

-- Consommation réelle de chaque véhicule sur 13 mois, d'un relevé de compteur au suivant.
-- Les 3 derniers intervalles sont comparés à tous ceux d'avant : un plein incomplet isolé ne déclenche rien.
create or replace function carbu.consommations(p_structure uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (
    select k.vehicule_id, k.quand, k.km, sum(k.litres) over (partition by k.vehicule_id order by k.quand, k.id) as cumul
    from carbu.tickets k join carbu.vehicules v on v.id = k.vehicule_id and v.actif and v.carburant2 is null
    where k.structure_id = p_structure and k.annule_le is null and k.quand > now() - interval '13 months'
  ), i as (
    select vehicule_id, quand, km - lag(km) over w as ecart, cumul - lag(cumul) over w as litres
    from t where km is not null window w as (partition by vehicule_id order by quand)
  ), r as (
    select *, row_number() over (partition by vehicule_id order by quand desc) as rang from i where ecart > 50
  ), s as (
    select vehicule_id, count(*) as n, sum(litres) * 100 / sum(ecart) as moyenne,
      sum(litres) filter (where rang <= 3) * 100 / nullif(sum(ecart) filter (where rang <= 3), 0) as recente,
      sum(litres) filter (where rang > 3) * 100 / nullif(sum(ecart) filter (where rang > 3), 0) as habituelle
    from r group by vehicule_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('vehicule', vehicule_id, 'n', n, 'moyenne', round(moyenne, 1),
    'recente', case when n >= 6 then round(recente, 1) when v.conso is not null then round(moyenne, 1) end,
    'habituelle', case when n >= 6 then round(habituelle, 1) else v.conso end,
    'alerte', case when n >= 6 then recente > habituelle * 1.2 else n >= 2 and coalesce(moyenne > v.conso * 1.2, false) end)), '[]')
  from s join carbu.vehicules v on v.id = s.vehicule_id
$$;

-- Tout ce que la personne connectée a le droit de voir, et rien d'autre.
create or replace function public.pro_tableau(p_structure uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  moi carbu.membres := carbu.moi(p_structure);
  equipe boolean := carbu.peut(moi, 'equipe'); trajets boolean := carbu.peut(moi, 'trajets');
  entretien boolean := carbu.peut(moi, 'entretien'); compta boolean := carbu.peut(moi, 'comptabilite');
begin
  return jsonb_build_object(
    'structure', (select jsonb_build_object('id', id, 'nom', nom, 'secteur', secteur, 'regles', regles, 'budget', case when compta or equipe then budget end, 'pays', pays,
      'devise', devise, 'tva', tva, 'devise_fixe', carbu.devise_fixe(id), 'controle', controle, 'modules', modules, 'releve_km', releve_km) from carbu.structures where id = p_structure),
    'moi', jsonb_build_object('id', moi.id, 'nom', moi.nom, 'role', moi.role, 'domicile', moi.retour_domicile,
      'permissions', case when moi.role = 'patron' then array['equipe','trajets','entretien','comptabilite'] else moi.permissions end, 'masquer', moi.masquer, 'push', moi.push, 'reglages', moi.reglages),
    'anciens', case when equipe then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'role', role, 'permissions', permissions, 'domicile', retour_domicile) order by nom), '[]')
      from carbu.membres where structure_id = p_structure and not actif) end,
    'vehicules', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', v.id, 'plaque', v.plaque, 'nom', v.nom, 'type', v.type, 'carburant', v.carburant, 'carburant2', v.carburant2, 'reservoir', v.reservoir,
        'hauteur', v.hauteur_m, 'tva', v.tva_pct, 'km', v.km, 'etat', v.etat_photos, 'statut', v.statut, 'conso', v.conso, 'depot', v.depot_id,
        'critair', v.critair, 'pneus', v.pneus, 'cles', v.cles, 'cles_le', v.cles_le, 'km_le', v.km_le,
        -- Un véhicule chez un client : tout le monde le voit, seul le planning voit qui.
        'loue', (select jsonb_build_object('id', l.id, 'numero', l.numero, 'fin', l.fin, 'type', l.type, 'client', case when trajets then l.client->>'nom' end)
          from carbu.locations l where l.vehicule_id = v.id and l.parti_le is not null and l.rendu_le is null and l.annule_le is null limit 1),
        -- Toute l'équipe voit pourquoi le véhicule ne roule plus.
        'hs', case when v.statut = 'hors_service' then (select jsonb_build_object('texte', g.texte, 'de', d.nom, 'quand', g.cree_le)
          from carbu.messages g join carbu.membres d on d.id = g.de_membre where g.vehicule_id = v.id and g.hs and g.regle_le is null order by g.cree_le desc limit 1) end, 'equipements', v.equipements,
        'note', case when equipe or trajets or entretien or a.membre_id = moi.id then v.note else '' end,
        'contrat', case when equipe or compta then v.contrat end, 'propre', z.propre, 'niveaux', z.niveaux,
        'lieu', z.lieu_retour, 'lieu_le', z.fin,
        -- Une échéance légale dépassée est montrée à tous : personne ne doit prendre la route sans le savoir.
        'expire', (select coalesce(jsonb_agg(e.libelle order by e.le), '[]') from carbu.entretiens e
          where e.vehicule_id = v.id and e.fait_le is null and e.type in ('controle_technique', 'assurance', 'tachygraphe', 'visite')
            and e.le < (now() at time zone 'Europe/Paris')::date),
        'documents', case when equipe or trajets or entretien or a.membre_id = moi.id then
          (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'type', f.type, 'nom', f.nom, 'pdf', f.mime = 'application/pdf') order by f.cree_le), '[]')
            from carbu.fichiers f where f.vehicule_id = v.id and f.usage = 'document') else '[]' end,
        'trajet', case when a.id is null then null when trajets or a.membre_id = moi.id then jsonb_build_object(
          'id', a.id, 'membre', a.membre_id, 'nom', m.nom, 'debut', a.debut, 'pause', a.en_pause, 'km', a.km_debut,
          'demande', a.demande_le, 'motif', a.demande_motif, 'projet', a.projet_id,
          'photos', exists (select 1 from carbu.fichiers f where f.attribution_id = a.id and f.usage = 'prise'))
          else jsonb_build_object('membre', null) end) order by v.nom, v.plaque), '[]')
      from carbu.vehicules v
      left join carbu.attributions a on a.vehicule_id = v.id and a.fin is null
      left join carbu.membres m on m.id = a.membre_id
      left join lateral (select lieu_retour, fin, propre, niveaux from carbu.attributions
        where vehicule_id = v.id and fin is not null order by fin desc limit 1) z on true
      where v.structure_id = p_structure and v.actif),
    -- Le nom et le téléphone du client du chantier : l'équipe sur place peut l'appeler.
    'projets', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'actif', actif, 'cree', cree_le, 'adresse', adresse, 'client', client_id, 'note', note,
        'client_nom', (select c.nom from carbu.clients c where c.id = client_id), 'client_pref', (select c.preferences from carbu.clients c where c.id = client_id), 'client_telephone', (select c.telephone from carbu.clients c where c.id = client_id),
        'lien', case when trajets or equipe then lien end, 'lien_nom', case when trajets or equipe then lien_nom end, 'acces', acces, 'affectes', affectes,
        'prevu', heures_prevues, 'passe_min', case when trajets or equipe or compta then (select coalesce(sum(greatest(0, extract(epoch from (coalesce(o.fin, now()) - o.debut)) / 60 - o.pause_min)), 0)::int
          from carbu.pointages o where o.projet_id = carbu.projets.id) end) order by nom), '[]')
      from carbu.projets where structure_id = p_structure and (actif or trajets or equipe or compta) and carbu.voit_projet(moi, affectes)),
    -- Les clés confiées : toutes pour le chef, celles qu'on a soi-même pour les autres.
    'demandes_client', case when compta or equipe then (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'client', d.client_id, 'nom', cl.nom, 'vente', d.vente_id,
        'texte', d.texte, 'photo', d.photo is not null, 'reponse', nullif(d.reponse, ''), 'repondu_le', d.repondu_le, 'traitee', d.traitee, 'cree_le', d.cree_le, 'panne', d.panne) order by d.cree_le desc), '[]')
      from carbu.demandes_client d join carbu.clients cl on cl.id = d.client_id where d.structure_id = p_structure and (not d.traitee or d.cree_le > now() - interval '90 days')) end,
    'fil', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'projet', f.projet_id, 'de', m.nom, 'de_id', f.de_membre, 'texte', f.texte, 'urgent', f.urgent,
        'mentions', f.mentions, 'quand', f.cree_le, 'piece', (select x.mime from carbu.fil_pieces x where x.fil_id = f.id)) order by f.cree_le), '[]')
      from (select * from carbu.fil where structure_id = p_structure and cree_le > now() - interval '90 days'
        and exists (select 1 from carbu.projets pv where pv.id = carbu.fil.projet_id and carbu.voit_projet(moi, pv.affectes)) order by cree_le desc limit 600) f join carbu.membres m on m.id = f.de_membre),
    'fil_lus', (select coalesce(jsonb_agg(jsonb_build_object('membre', l.membre_id, 'projet', l.projet_id, 'lu', l.lu_le)), '[]')
      from carbu.fil_lus l join carbu.membres m on m.id = l.membre_id where m.structure_id = p_structure),
    'contrats_entretien', case when trajets or entretien or compta then (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'client', x.client_id, 'type', x.type,
        'libelle', x.libelle, 'prochain', x.prochain, 'mois', x.tous_mois, 'fait', x.fait_le) order by x.prochain), '[]')
      from carbu.contrats_entretien x where x.structure_id = p_structure) else '[]' end,
    'creneaux', case when trajets then (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'jour', x.jour, 'heure', x.heure, 'duree', x.duree,
        'client', x.client_id, 'nom', c.nom, 'motif', x.motif, 'pris', x.pris_le, 'confirme', x.confirme_le, 'mission', x.mission_id) order by x.jour, x.heure), '[]')
      from carbu.creneaux x left join carbu.clients c on c.id = x.client_id where x.structure_id = p_structure and x.jour >= current_date - 1) else '[]' end,
    'tournees', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom, 'jours', x.jours, 'client', x.client_id, 'client_nom', c.nom,
        'client_pref', c.preferences, 'adresse', x.adresse, 'membre', x.membre_id, 'taches', x.taches) order by x.nom), '[]')
      from carbu.tournees x left join carbu.clients c on c.id = x.client_id
      where x.structure_id = p_structure and x.actif and (trajets or equipe or x.membre_id is null or x.membre_id = moi.id)),
    'passages', (select coalesce(jsonb_agg(jsonb_build_object('tournee', s.tournee_id, 'jour', s.jour, 'coches', s.coches, 'fini', s.fini_le, 'par', m.nom, 'note', s.note)), '[]')
      from carbu.passages s left join carbu.membres m on m.id = s.par
      where s.structure_id = p_structure and s.jour > current_date - 35),
    'equipements', case when trajets or entretien or equipe or compta then (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'client', x.client_id, 'type', x.type,
        'modele', x.modele, 'serie', x.numero_serie, 'emplacement', x.emplacement, 'pose', x.pose_le, 'garantie', x.garantie_fin, 'genre', x.genre) order by x.cree_le), '[]')
      from carbu.equipements x where x.structure_id = p_structure and x.actif) else '[]' end,
    'outil_histo', (select coalesce(jsonb_agg(jsonb_build_object('element', h.element_id, 'quand', h.quand, 'quoi', h.quoi, 'detail', h.detail, 'par', h.par) order by h.quand desc), '[]')
      from (select * from carbu.outil_histo where structure_id = p_structure and (trajets or equipe or entretien or compta) order by quand desc limit 500) h),
    'logistique', jsonb_build_object(
      'lieux', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nom', l.nom, 'type', l.type, 'vehicule', l.vehicule_id, 'actif', l.actif) order by l.type, l.nom), '[]')
        from carbu.lieux_stock l where l.structure_id = p_structure and l.actif),
      'articles', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nom', a.nom, 'reference', a.reference, 'code', a.code, 'unite', a.unite,
          'achat', case when compta or trajets then a.prix_achat end, 'fournisseur', a.fournisseur_id, 'ref_fournisseur', a.ref_fournisseur, 'delai', a.delai_jours,
          'seuil_commande', a.seuil_commande, 'seuil_rupture', a.seuil_rupture,
          'stocks', (select coalesce(jsonb_agg(jsonb_build_object('lieu', st.lieu_id, 'q', st.quantite, 'ou', st.emplacement)), '[]') from carbu.stocks st where st.article_id = a.id)) order by a.nom), '[]')
        from carbu.articles a where a.structure_id = p_structure and a.actif),
      'mouvements', (select coalesce(jsonb_agg(x.j order by x.le desc), '[]') from (
        select mv.le, jsonb_build_object('id', mv.id, 'article', mv.article_id, 'lieu', mv.lieu_id, 'vers', mv.vers_lieu, 'projet', mv.projet_id, 'motif', mv.motif,
          'delta', mv.delta, 'apres', mv.apres, 'nom', mm.nom, 'note', mv.note, 'le', mv.le) as j
        from carbu.mouvements mv left join carbu.membres mm on mm.id = mv.membre_id where mv.structure_id = p_structure order by mv.le desc limit 300) x),
      'commandes', (select coalesce(jsonb_agg(x.j order by x.cree_le desc), '[]') from (
        select c.cree_le, jsonb_build_object('id', c.id, 'fournisseur', c.fournisseur_id, 'statut', c.statut, 'lignes', c.lignes, 'suivi', c.suivi, 'cree_le', c.cree_le, 'maj_le', c.maj_le) as j
        from carbu.commandes c where c.structure_id = p_structure and (c.statut in ('a_envoyer', 'envoyee') or c.maj_le > now() - interval '120 days') order by c.cree_le desc limit 200) x),
      'preparations', (select coalesce(jsonb_agg(x.j order by x.cree_le desc), '[]') from (
        select pr.cree_le, jsonb_build_object('id', pr.id, 'nom', pr.nom, 'projet', pr.projet_id, 'lieu', pr.lieu_id, 'vers', pr.vers_lieu, 'statut', pr.statut,
          'lignes', pr.lignes, 'suivi', pr.suivi, 'sortie_faite', pr.sortie_faite, 'maj_le', pr.maj_le) as j
        from carbu.preparations pr where pr.structure_id = p_structure and (pr.statut <> 'livree' or pr.maj_le > now() - interval '60 days') order by pr.cree_le desc limit 200) x)),
    'phrases', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'texte', f.texte, 'par', f.membre_id) order by f.cree_le desc), '[]')
      from carbu.phrases f where f.structure_id = p_structure),
    'cles', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'projet', c.projet_id, 'libelle', c.libelle, 'membre', c.membre_id, 'nom', m.nom,
        'depuis', c.depuis, 'rendue', c.rendue_le, 'historique', c.historique) order by c.rendue_le nulls first, c.depuis desc), '[]')
      from carbu.cles c left join carbu.membres m on m.id = c.membre_id
      where c.structure_id = p_structure and (c.rendue_le is null or c.rendue_le > now() - interval '30 days') and (trajets or equipe or c.membre_id = moi.id)),
    'elements', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'sorte', e.sorte, 'projet', e.projet_id, 'vehicule', e.vehicule_id, 'libelle', e.libelle,
        'quantite', e.quantite, 'unite', e.unite, 'prix_ht', case when (compta or trajets) and not ('prix' = any(moi.masquer)) then e.prix_ht end, 'seuil', e.seuil, 'etat', e.etat,
        'membre', e.membre_id, 'nom', m.nom, 'depuis', e.depuis, 'chez', e.chez_projet, 'controle', e.controle, 'controle_le', e.controle_le, 'etat_outil', e.etat_outil, 'fait_par', coalesce(f.nom, nullif(e.fait_nom, '')), 'fait_le', e.fait_le, 'cree_par', e.cree_par) order by e.cree_le), '[]')
      from carbu.elements e left join carbu.membres m on m.id = e.membre_id left join carbu.membres f on f.id = e.fait_par
      where e.structure_id = p_structure and (e.projet_id is null or exists (select 1 from carbu.projets pv where pv.id = e.projet_id and carbu.voit_projet(moi, pv.affectes))) and (e.etat = 'a_faire' or e.sorte in ('bord', 'stock', 'outil', 'materiau') or e.fait_le > now() - interval '30 days'
        -- Toutes les tâches des chantiers en cours, pour montrer l'avancement.
        or (e.sorte = 'tache' and exists (select 1 from carbu.projets pp where pp.id = e.projet_id and pp.actif)))),
    'reservations', (select coalesce(jsonb_agg(x.j order by x.debut), '[]') from (
      select r.debut, jsonb_build_object('id', r.id, 'vehicule', r.vehicule_id, 'debut', r.debut, 'fin', r.fin, 'pour_moi', r.membre_id = moi.id,
        'nom', case when trajets or r.membre_id = moi.id then m.nom end, 'statut', r.statut, 'motif', case when trajets or r.membre_id = moi.id then r.motif end) as j
      from carbu.reservations r join carbu.membres m on m.id = r.membre_id join carbu.vehicules v on v.id = r.vehicule_id and v.actif
      where r.structure_id = p_structure and r.fin > now() and (r.statut = 'acceptee' or trajets or r.membre_id = moi.id) order by r.debut limit 500) x),
    'habilitations', (select coalesce(jsonb_agg(jsonb_build_object('membre', h.membre_id, 'nom', m.nom, 'type', h.type, 'le', h.expire_le) order by h.expire_le), '[]')
      from carbu.habilitations h join carbu.membres m on m.id = h.membre_id and m.actif
      where h.structure_id = p_structure and (equipe or h.membre_id = moi.id)),
    'materiel', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'membre', o.membre_id, 'nom', m.nom, 'parti', not m.actif, 'type', o.type, 'libelle', o.nom,
        'fin', o.fin_numero, 'remis', o.remis_le, 'a_desactiver', o.a_desactiver_le, 'desactive', o.desactive_le) order by o.remis_le, o.id), '[]')
      from carbu.materiel o join carbu.membres m on m.id = o.membre_id
      where o.structure_id = p_structure and o.rendu_le is null and (m.actif or o.desactive_le is null) and (equipe or o.membre_id = moi.id)),
    'fournisseurs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'type', type, 'nom', nom, 'telephone', telephone, 'email', email) order by type, nom), '[]')
      from carbu.fournisseurs where structure_id = p_structure and (entretien or equipe or compta)),
    'sinistres', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'vehicule', vehicule_id, 'le', le, 'detail', detail, 'cout', cout, 'franchise', franchise, 'clos', clos) order by le desc), '[]')
      from carbu.sinistres where structure_id = p_structure and entretien),
    'avances', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'membre', o.membre_id, 'nom', m.nom, 'le', o.le, 'montant', o.montant, 'detail', o.detail) order by o.le desc), '[]')
      from carbu.avances o join carbu.membres m on m.id = o.membre_id where o.structure_id = p_structure and (compta or o.membre_id = moi.id)),
    'rapports', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'projet', r.projet_id, 'sorte', r.sorte, 'contenu', r.contenu, 'signe', r.signature is not null,
        'signe_nom', r.signe_nom, 'par', m.nom, 'cree', r.cree_le) order by r.cree_le desc), '[]')
      from carbu.rapports r left join carbu.membres m on m.id = r.cree_par
      where r.structure_id = p_structure and r.cree_le > now() - interval '25 months'),
    'photos_chantier', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'projet', x.projet_id, 'moment', x.moment, 'legende', x.legende, 'par', m.nom,
        'membre', x.membre_id, 'cree', x.cree_le) order by x.cree_le), '[]')
      from carbu.photos_chantier x join carbu.projets p on p.id = x.projet_id and p.actif and carbu.voit_projet(moi, p.affectes) left join carbu.membres m on m.id = x.membre_id
      where x.structure_id = p_structure),
    'pointages', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'membre', o.membre_id, 'nom', m.nom, 'debut', o.debut, 'fin', o.fin, 'pause', o.pause_min,
        'corrige', o.corrige_par is not null, 'projet', o.projet_id) order by o.debut desc), '[]')
      from carbu.pointages o join carbu.membres m on m.id = o.membre_id
      where o.structure_id = p_structure and o.debut > now() - interval '62 days' and (((equipe or compta) and not ('heures' = any(moi.masquer))) or o.membre_id = moi.id)),
    'absences', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'membre', o.membre_id, 'du', o.du, 'au', o.au, 'statut', o.statut) order by o.du), '[]')
      from carbu.absences o where o.structure_id = p_structure and o.au >= date_trunc('month', current_date)::date and (trajets or o.membre_id = moi.id)),
    'annuaire', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'role', role, 'tel', telephone) order by nom), '[]')
      from carbu.membres where structure_id = p_structure and actif),
    'heures_semaine', (select heures_semaine from carbu.structures where id = p_structure),
    'conges', (select coalesce(jsonb_agg(jsonb_build_object('membre', m.id, 'an', m.conges_an, 'debut', d.debut,
        'pris', (select count(*) from carbu.absences a cross join lateral generate_series(greatest(a.du, d.debut), least(a.au, (d.debut + interval '1 year' - interval '1 day')::date), interval '1 day') j
          where a.membre_id = m.id and a.statut = 'acceptee' and a.au >= d.debut and extract(isodow from j) < 6))), '[]')
      from carbu.membres m cross join (select (case when extract(month from current_date) >= 6 then make_date(extract(year from current_date)::int, 6, 1)
        else make_date(extract(year from current_date)::int - 1, 6, 1) end) as debut) d
      where m.structure_id = p_structure and m.actif and (equipe or trajets or m.id = moi.id)),
    'atelier', case when equipe or entretien then (select coalesce(jsonb_agg(x.j order by x.maj desc), '[]') from (
      select a.maj, jsonb_build_object('id', a.id, 'statut', a.statut, 'fiche', a.fiche, 'cree', a.cree_le, 'maj', a.maj, 'par', m.nom) as j
      from carbu.atelier a left join carbu.membres m on m.id = a.par where a.structure_id = p_structure order by a.statut = 'livree', a.maj desc limit 500) x) else '[]' end,
    'consos', case when trajets or entretien or compta then carbu.consommations(p_structure) else '[]' end,
    'frais', (select coalesce(jsonb_agg(x.j order by x.quand desc), '[]') from (
      select r.quand, jsonb_build_object('id', r.id, 'quand', r.quand, 'plaque', coalesce(v.plaque, nullif(r.plaque_libre, '')), 'nom', m.nom, 'type', r.type, 'montant', r.montant,
        'tva', r.tva, 'numero', r.numero, 'detail', r.detail, 'projet', p.nom, 'photo', f.id, 'convives', r.convives) as j
      from carbu.frais r left join carbu.vehicules v on v.id = r.vehicule_id join carbu.membres m on m.id = r.membre_id
      left join carbu.projets p on p.id = r.projet_id left join carbu.fichiers f on f.frais_id = r.id
      where r.structure_id = p_structure and r.annule_le is null and (compta or r.membre_id = moi.id) and r.quand > now() - interval '13 months'
      order by r.quand desc limit case when compta then 2000 else 30 end) x),
    'depots', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'adresse', adresse, 'lat', lat, 'lng', lng, 'rayon', rayon_m) order by nom), '[]')
      from carbu.depots where structure_id = p_structure and actif and equipe),
    'membres', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'role', role, 'domicile', retour_domicile,
        'permissions', permissions, 'masquer', masquer, 'inscrit', user_id is not null, 'plafond', case when equipe or compta then plafond end,
        'code', case when equipe and user_id is null and code_expire > now() then code end) order by nom), '[]')
      from carbu.membres where structure_id = p_structure and actif and (equipe or trajets or entretien or compta)),
    'messages', (select coalesce(jsonb_agg(x.j order by x.cree_le desc), '[]') from (
      select g.cree_le, jsonb_build_object('id', g.id, 'type', g.type, 'de', d.nom, 'de_id', d.id, 'a', r.nom,
          'fichier', case when g.type = 'probleme' or moi.id in (g.a_membre, g.de_membre) then (select jsonb_build_object('id', f.id, 'nom', f.nom, 'pdf', f.mime = 'application/pdf') from carbu.fichiers f where f.message_id = g.id limit 1) end, 'pour_moi', g.a_membre = moi.id,
          'de_moi', g.de_membre = moi.id, 'vehicule', g.vehicule_id, 'plaque', v.plaque, 'texte', g.texte, 'categorie', g.categorie, 'hs', g.hs, 'quand', g.cree_le, 'lu', g.lu_le, 'regle', g.regle_le) as j
      from carbu.messages g join carbu.membres d on d.id = g.de_membre
      left join carbu.membres r on r.id = g.a_membre left join carbu.vehicules v on v.id = g.vehicule_id
      where g.structure_id = p_structure and (g.a_membre = moi.id or g.de_membre = moi.id
        or (g.type = 'probleme' and (entretien or trajets)) or (g.type = 'consigne' and trajets and r.role is distinct from 'patron'))
      order by g.cree_le desc limit 60) x),
    'locations', case when trajets or compta then (select coalesce(jsonb_agg(x.j order by x.debut desc), '[]') from (
      select l.debut, jsonb_build_object('id', l.id, 'numero', l.numero, 'type', l.type, 'vehicule', l.vehicule_id, 'client_id', l.client_id, 'client', l.client,
        'debut', l.debut, 'fin', l.fin, 'prix', l.prix, 'caution', l.caution, 'km_inclus', l.km_inclus, 'prix_km', l.prix_km, 'prix_retard', l.prix_retard,
        'prix_litre', l.prix_litre, 'conditions', l.conditions, 'parti', l.parti_le, 'km_depart', l.km_depart, 'niveau_depart', l.niveau_depart,
        'permis', l.permis_verifie, 'note_depart', l.note_depart, 'rendu', l.rendu_le, 'km_retour', l.km_retour, 'niveau_retour', l.niveau_retour,
        'note_retour', l.note_retour, 'frais', l.frais, 'total_frais', l.total_frais, 'caution_statut', l.caution_statut, 'caution_retenue', l.caution_retenue,
        'litige', l.litige, 'signe_retour', l.signature_retour is not null) as j
      from carbu.locations l where l.structure_id = p_structure and l.annule_le is null
        and (l.rendu_le is null or l.rendu_le > now() - interval '120 days' or l.litige)
      order by l.debut desc limit 1000) x) else '[]' end,
    'clients', case when trajets or entretien then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'telephone', telephone, 'email', email, 'adresse', adresse, 'note', note,
        'permis', permis, 'permis_le', permis_le, 'rappels', rappels, 'preferences', preferences, 'remise', remise) order by nom), '[]')
      from carbu.clients where structure_id = p_structure) else '[]' end,
    'voitures_clients', case when trajets or entretien then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'client', client_id, 'plaque', plaque, 'nom', nom,
        'ct_le', ct_le, 'entretien_le', entretien_le, 'entretien_km', entretien_km, 'note', note, 'relance_le', relance_le) order by plaque), '[]')
      from carbu.voitures_clients where structure_id = p_structure) else '[]' end,
    'rendez_vous', case when trajets or entretien then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'client', client_id, 'voiture_id', voiture_id, 'jour', jour, 'heure', heure,
        'nom', nom, 'telephone', telephone, 'voiture', voiture, 'plaque', plaque, 'travaux', travaux, 'statut', statut) order by jour, heure), '[]')
      from carbu.rendez_vous where structure_id = p_structure and jour between current_date - 7 and current_date + 120 and statut <> 'annule') else '[]' end,
    'facturation', case when compta or equipe then (select facturation from carbu.structures where id = p_structure) end,
    'ventes', case when compta and not ('devis' = any(moi.masquer)) then (select coalesce(jsonb_agg(x.j order by x.cree_le desc), '[]') from (
      select v.cree_le, jsonb_build_object('id', v.id, 'type', v.type, 'numero', v.numero, 'statut', v.statut, 'emis', v.emis_le, 'date_prestation', v.date_prestation,
        'echeance', v.echeance, 'valable', v.valable_jusqu, 'client_id', v.client_id, 'client', v.client, 'categorie', v.categorie, 'lignes', v.lignes,
        'ht', v.total_ht, 'tva', v.total_tva, 'ttc', v.total_ttc, 'details', v.details, 'objet', v.objet, 'notes', v.notes, 'vendeur', v.vendeur,
        'source', v.source_id, 'location', v.location_id, 'accepte', v.accepte_le, 'signe', v.signature is not null, 'cree', v.cree_le, 'conditions', v.conditions,
        'lien', v.lien, 'reponse_nom', v.reponse_nom, 'projet', v.projet_id) as j
      from carbu.ventes v where v.structure_id = p_structure and (v.statut = 'brouillon' or v.cree_le > now() - interval '25 months')
      order by v.cree_le desc limit 3000) x) else '[]' end,
    'modeles', case when compta then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'lignes', lignes) order by nom), '[]')
      from carbu.modeles where structure_id = p_structure) else '[]' end,
    'prix', case when compta then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'designation', designation, 'unite', unite, 'prix_ht', prix_ht, 'tva', tva) order by designation), '[]')
      from carbu.prix where structure_id = p_structure) else '[]' end,
    'missions', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'jour', x.jour, 'ordre', x.ordre, 'membre', x.membre_id, 'nom', m.nom, 'vehicule', x.vehicule_id,
        'titre', x.titre, 'adresse', x.adresse, 'detail', x.detail, 'heure', x.heure, 'fait', x.fait_le, 'note', x.note,
        'client', x.client_id, 'client_pref', c.preferences) order by x.jour, x.ordre, x.heure, x.cree_le), '[]')
      from carbu.missions x left join carbu.membres m on m.id = x.membre_id left join carbu.clients c on c.id = x.client_id
      where x.structure_id = p_structure and x.jour between current_date - 1 and current_date + 14 and (trajets or x.membre_id = moi.id or x.membre_id is null)),
    'entretiens', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'vehicule', e.vehicule_id, 'libelle', e.libelle, 'km', e.km, 'le', e.le, 'type', e.type, 'mois', e.tous_les_mois, 'jours', e.tous_les_jours, 'cout', e.cout, 'tous_km', e.tous_les_km)), '[]')
      from carbu.entretiens e join carbu.vehicules v on v.id = e.vehicule_id and v.actif
      where e.structure_id = p_structure and e.fait_le is null and entretien),
    'tickets', (select coalesce(jsonb_agg(x.j order by x.quand desc), '[]') from (
      select t.quand, jsonb_build_object('id', t.id, 'quand', t.quand, 'plaque', v.plaque, 'nom', m.nom, 'station', t.station, 'numero', t.numero, 'carburant', t.carburant,
          'litres', t.litres, 'montant', t.montant, 'km', t.km, 'membre', t.membre_id, 'prix_min', t.prix_min, 'tva_pct', t.tva_pct, 'taux', t.taux_tva, 'pays', t.pays, 'corrections', case when compta then t.corrections else '[]' end, 'projet', (select nom from carbu.projets where id = t.projet_id),
          'photo', exists (select 1 from carbu.ticket_photos f where f.ticket_id = t.id),
          'a_verifier', case when compta then t.a_verifier else '{}' end) as j
      from carbu.tickets t join carbu.vehicules v on v.id = t.vehicule_id join carbu.membres m on m.id = t.membre_id
      where t.structure_id = p_structure and t.annule_le is null and (compta or t.membre_id = moi.id)
        and t.quand > now() - interval '13 months'
      order by t.quand desc limit case when compta then 2000 else 30 end) x)
  );
end $$;

create or replace function public.pro_historique(p_structure uuid, p_vehicule uuid, p_avant bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform carbu.exiger(p_structure, 'trajets');
  return (select coalesce(jsonb_agg(x.j order by x.id desc), '[]') from (
    select e.id, jsonb_build_object('id', e.id, 'type', e.type, 'quand', e.quand, 'plaque', v.plaque,
      'nom', c.nom, 'auteur', u.nom, 'detail', e.detail) as j
    from carbu.evenements e join carbu.vehicules v on v.id = e.vehicule_id
    join carbu.attributions a on a.id = e.attribution_id join carbu.membres c on c.id = a.membre_id
    join carbu.membres u on u.id = e.auteur_id
    where e.structure_id = p_structure and (p_vehicule is null or e.vehicule_id = p_vehicule) and (p_avant is null or e.id < p_avant)
    order by e.id desc limit 50) x);
end $$;

-- Journal complet d'une période, pour un client ou un litige.
create or replace function public.pro_journal(p_structure uuid, p_vehicule uuid, p_membre uuid, p_projet uuid, p_du timestamptz, p_au timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform carbu.exiger(p_structure, 'trajets');
  return (select coalesce(jsonb_agg(x.j order by x.id), '[]') from (
    select e.id, jsonb_build_object('id', e.id, 'type', e.type, 'quand', e.quand, 'plaque', v.plaque,
      'nom', c.nom, 'auteur', u.nom, 'detail', e.detail, 'projet', p.nom) as j
    from carbu.evenements e join carbu.vehicules v on v.id = e.vehicule_id
    join carbu.attributions a on a.id = e.attribution_id join carbu.membres c on c.id = a.membre_id
    join carbu.membres u on u.id = e.auteur_id left join carbu.projets p on p.id = a.projet_id
    where e.structure_id = p_structure and e.quand >= p_du and e.quand < p_au
      and (p_vehicule is null or e.vehicule_id = p_vehicule) and (p_membre is null or a.membre_id = p_membre)
      and (p_projet is null or a.projet_id = p_projet)
    order by e.id limit 5000) x);
end $$;

-- Trajets terminés ou en cours avec leurs photos d'état des lieux.
create or replace function public.pro_etats(p_structure uuid, p_vehicule uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform carbu.exiger(p_structure, 'trajets');
  return (select coalesce(jsonb_agg(x.j order by x.litige desc, x.debut desc), '[]') from (
    select a.debut, a.litige_le is not null as litige, jsonb_build_object('id', a.id, 'nom', m.nom, 'debut', a.debut, 'fin', a.fin,
      'km_debut', a.km_debut, 'km_fin', a.km_fin, 'lieu', a.lieu_retour, 'litige', a.litige_le, 'motif', a.litige_motif,
      'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'moment', f.usage, 'vue', f.type)), '[]')
        from carbu.fichiers f where f.attribution_id = a.id and (a.litige_le is not null or f.cree_le > now() - interval '30 days'))) as j
    from carbu.attributions a join carbu.membres m on m.id = a.membre_id
    where a.structure_id = p_structure and a.vehicule_id = p_vehicule
    order by a.litige_le is null, a.debut desc limit 15) x);
end $$;

/* ------------------------------ Réglages, parc, finances -------------------- */

drop function if exists public.pro_reglages(uuid, text, numeric, text[]);
drop function if exists public.pro_reglages(uuid, text, numeric, text[], text, numeric);
create or replace function public.pro_reglages(p_structure uuid, p_regles text, p_budget numeric, p_pays text[], p_devise text default null, p_tva numeric default null,
  p_controle text[] default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform carbu.exiger(p_structure, 'equipe');
  if exists (select 1 from unnest(coalesce(p_pays, '{}')) x where x !~ '^[A-Z]{2}$') then raise exception 'Écrivez les pays avec 2 lettres, par exemple FR ou BE.'; end if;
  if p_devise !~ '^[A-Z]{3}$' then raise exception 'Choisissez la monnaie.'; end if;
  if p_tva not between 0 and 40 then raise exception 'Le taux de TVA doit être entre 0 et 40.'; end if;
  if p_devise <> (select devise from carbu.structures where id = p_structure for update) and carbu.devise_fixe(p_structure) then
    raise exception 'La monnaie ne peut plus changer : des montants sont déjà enregistrés.';
  end if;
  update carbu.structures set devise = coalesce(p_devise, devise), tva = coalesce(p_tva, tva), regles = left(trim(coalesce(p_regles, '')), 1500), budget = p_budget, pays = coalesce(p_pays, '{}'),
    controle = case when p_controle is null then controle else (select coalesce(array_agg(left(trim(x), 60)), '{}') from (select x from unnest(p_controle) x where trim(x) <> '' limit 15) y) end where id = p_structure;
end $$;

drop function if exists public.pro_parc(uuid, uuid, text, text, text[], jsonb);
create or replace function public.pro_parc(p_vehicule uuid, p_depot uuid, p_statut text, p_note text, p_equipements text[], p_contrat jsonb, p_conso numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.vehicules;
begin
  select * into v from carbu.vehicules where id = p_vehicule for update;
  perform carbu.exiger(v.structure_id, 'equipe');
  if p_conso not between 1 and 150 then raise exception 'La consommation doit être entre 1 et 150.'; end if;
  if p_depot is not null and not exists (select 1 from carbu.depots where id = p_depot and structure_id = v.structure_id) then raise exception 'Dépôt introuvable.'; end if;
  if p_contrat is not null and not (p_contrat ?& array['debut', 'fin', 'km_debut', 'km']) then raise exception 'Complétez le contrat de location.'; end if;
  if p_contrat is not null and (p_contrat->>'fin')::date <= (p_contrat->>'debut')::date then raise exception 'La fin du contrat doit être après le début.'; end if;
  update carbu.vehicules set depot_id = p_depot, depot_le = case when p_depot is distinct from v.depot_id then current_date else depot_le end,
    statut = p_statut, note = left(trim(coalesce(p_note, '')), 500), equipements = (coalesce(p_equipements, '{}'))[1:15], contrat = p_contrat, conso = p_conso where id = v.id;
end $$;

create or replace function public.pro_statut(p_vehicule uuid, p_statut text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  moi := carbu.moi(v_structure);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  update carbu.vehicules set statut = p_statut where id = p_vehicule;
end $$;

create or replace function public.pro_fournisseur(p_structure uuid, p_id uuid, p_type text, p_nom text, p_telephone text, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if not (carbu.peut(moi, 'entretien') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_id is not null and p_nom is null then delete from carbu.fournisseurs where id = p_id and structure_id = p_structure; return; end if;
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Indiquez le nom.'; end if;
  insert into carbu.fournisseurs (structure_id, type, nom, telephone, email)
    values (p_structure, p_type, left(trim(p_nom), 120), left(trim(coalesce(p_telephone, '')), 30), left(trim(coalesce(p_email, '')), 120));
end $$;

create or replace function public.pro_sinistre(p_vehicule uuid, p_le date, p_detail text, p_cout numeric, p_franchise numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  perform carbu.exiger(v_structure, 'entretien');
  if p_le is null or p_le > current_date then raise exception 'Indiquez la date du sinistre.'; end if;
  if length(trim(coalesce(p_detail, ''))) < 2 then raise exception 'Décrivez le sinistre.'; end if;
  insert into carbu.sinistres (structure_id, vehicule_id, le, detail, cout, franchise)
    values (v_structure, p_vehicule, p_le, left(trim(p_detail), 300), coalesce(p_cout, 0), coalesce(p_franchise, 0));
end $$;

create or replace function public.pro_sinistre_clos(p_sinistre uuid, p_cout numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.sinistres where id = p_sinistre;
  perform carbu.exiger(v_structure, 'entretien');
  update carbu.sinistres set clos = true, cout = coalesce(p_cout, cout) where id = p_sinistre;
end $$;

create or replace function public.pro_avance(p_membre uuid, p_montant numeric, p_le date, p_detail text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.membres where id = p_membre;
  perform carbu.exiger(v_structure, 'comptabilite');
  if p_montant is null or p_montant = 0 or abs(p_montant) > carbu.plafond(v_structure) then raise exception 'Indiquez le montant.'; end if;
  insert into carbu.avances (structure_id, membre_id, montant, le, detail) values (v_structure, p_membre, p_montant, coalesce(p_le, current_date), left(trim(coalesce(p_detail, '')), 120));
end $$;

create or replace function public.pro_absence(p_membre uuid, p_du date, p_au date) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.membres where id = p_membre and actif;
  perform carbu.exiger(v_structure, 'trajets');
  if p_du is null or p_au is null or p_au < p_du then raise exception 'La fin doit être après le début.'; end if;
  insert into carbu.absences (structure_id, membre_id, du, au) values (v_structure, p_membre, p_du, p_au);
end $$;

create or replace function public.pro_annuler_absence(p_absence uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.absences where id = p_absence;
  -- Le salarié peut retirer sa propre demande tant qu'elle attend une réponse.
  if exists (select 1 from carbu.absences where id = p_absence and statut = 'demandee' and membre_id = (carbu.moi(v_structure)).id) then
    delete from carbu.absences where id = p_absence;
    return;
  end if;
  perform carbu.exiger(v_structure, 'trajets');
  delete from carbu.absences where id = p_absence;
end $$;

-- Une correction garde l'ancienne valeur, l'auteur et l'heure.
create or replace function public.pro_corriger_ticket(p_ticket uuid, p_litres numeric, p_montant numeric, p_km int) returns void
language plpgsql security definer set search_path = '' as $$
declare t carbu.tickets; moi carbu.membres;
begin
  select * into t from carbu.tickets where id = p_ticket for update;
  moi := carbu.exiger(t.structure_id, 'comptabilite');
  if p_litres is null or p_litres <= 0 or p_litres > 3000 then raise exception 'Indiquez le nombre de litres.'; end if;
  if p_montant is null or p_montant <= 0 or p_montant > carbu.plafond(t.structure_id) then raise exception 'Indiquez le montant payé.'; end if;
  if (p_litres, p_montant) = (t.litres, t.montant) and p_km is not distinct from t.km then return; end if;
  update carbu.tickets set litres = p_litres, montant = p_montant, km = p_km, corrections = corrections || jsonb_build_array(jsonb_build_object(
    'par', moi.nom, 'quand', now(), 'litres', t.litres, 'montant', t.montant, 'km', t.km)) where id = t.id;
end $$;

-- Usage du parc sur 90 jours : calculé seulement quand l'écran est ouvert.
create or replace function public.pro_usage(p_structure uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('vehicule', v.id,
      'jours', (select count(distinct d) from carbu.attributions a, generate_series(greatest(a.debut, now() - interval '90 days')::date, coalesce(a.fin, now())::date, interval '1 day') d
        where a.vehicule_id = v.id and coalesce(a.fin, now()) > now() - interval '90 days'),
      'arret', (select round(avg(extract(epoch from x.suivant - x.fin) / 3600)::numeric, 1) from (
        select fin, lead(debut) over (order by debut) as suivant from carbu.attributions where vehicule_id = v.id and debut > now() - interval '90 days') x where x.suivant > x.fin),
      'carburant', (select coalesce(sum(montant), 0) from carbu.tickets where vehicule_id = v.id and annule_le is null and quand > now() - interval '90 days'),
      'frais', (select coalesce(sum(montant), 0) from carbu.frais where vehicule_id = v.id and type <> 'garage' and annule_le is null and quand > now() - interval '90 days'),
      'entretien', (select coalesce(sum(cout), 0) from carbu.entretiens where vehicule_id = v.id and fait_le > now() - interval '90 days')
        + (select coalesce(sum(montant), 0) from carbu.frais where vehicule_id = v.id and type = 'garage' and annule_le is null and quand > now() - interval '90 days'))), '[]')
    from carbu.vehicules v where v.structure_id = p_structure and v.actif);
end $$;

-- Interventions faites et pannes passées d'un véhicule, ou de toute la flotte.
create or replace function public.pro_interventions(p_structure uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform carbu.exiger(p_structure, 'entretien');
  return jsonb_build_object(
    'faits', (select coalesce(jsonb_agg(x.j order by x.fait_le desc), '[]') from (select e.fait_le, jsonb_build_object('quand', e.fait_le, 'vehicule', e.vehicule_id,
        'libelle', e.libelle, 'cout', e.cout, 'garage', f.nom, 'numero', e.numero, 'tva', e.tva) as j from carbu.entretiens e left join carbu.fournisseurs f on f.id = e.fournisseur_id
      where e.structure_id = p_structure and e.fait_le is not null order by e.fait_le desc limit 300) x),
    'pannes', (select coalesce(jsonb_agg(x.j order by x.cree_le desc), '[]') from (select g.cree_le, jsonb_build_object('quand', g.cree_le, 'vehicule', g.vehicule_id,
        'categorie', g.categorie, 'texte', g.texte, 'regle', g.regle_le) as j from carbu.messages g
      where g.structure_id = p_structure and g.type = 'probleme' order by g.cree_le desc limit 300) x));
end $$;

-- Bilan d'une année : l'année demandée et la précédente, additionnées par mois, par véhicule et par type de dépense.
-- Le calcul de la TVA se fait ticket par ticket, comme dans l'application, pour retrouver le même total au centime.
create or replace function public.pro_annee(p_structure uuid, p_annee int, p_fuseau text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); z text := 'UTC'; a timestamptz; b timestamptz;
begin
  if not carbu.peut(moi, 'comptabilite') then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_annee is null or p_annee not between 2000 and 2100 then raise exception 'Choisissez une année.'; end if;
  begin
    perform now() at time zone p_fuseau;
    z := coalesce(p_fuseau, z);
  exception when others then z := 'UTC';
  end;
  a := make_timestamp(p_annee - 1, 1, 1, 0, 0, 0) at time zone z;
  b := make_timestamp(p_annee + 1, 1, 1, 0, 0, 0) at time zone z;
  return jsonb_build_object(
    'premiere', (select extract(year from min(q) at time zone z)::int from (
      select min(quand) as q from carbu.tickets where structure_id = p_structure and annule_le is null
      union all select min(quand) from carbu.frais where structure_id = p_structure and annule_le is null
      union all select min(fait_le) from carbu.entretiens where structure_id = p_structure and cout > 0) x),
    'lignes', (select coalesce(jsonb_agg(jsonb_build_object('mois', y.mois, 'plaque', v.plaque, 'nom', v.nom, 'genre', y.genre, 'nombre', y.nombre,
        'montant', y.montant, 'tva', y.tva, 'recuperable', y.recuperable, 'litres', y.litres, 'kwh', y.kwh) order by y.mois, v.plaque, y.genre), '[]')
      from (
        select to_char(d.quand at time zone z, 'YYYY-MM') as mois, d.vehicule_id, d.genre, count(*) as nombre, sum(d.montant) as montant,
          sum(d.tva) as tva, sum(round(d.tva * d.pct / 100, 2)) as recuperable, sum(d.litres) as litres, sum(d.kwh) as kwh
        from (
          select quand, vehicule_id, 'carburant' as genre, montant, round(montant - montant / (1 + coalesce(taux_tva, 20) / 100.0), 2) as tva, tva_pct as pct,
              case when carburant = 'Électrique' then 0 else litres end as litres, case when carburant = 'Électrique' then litres else 0 end as kwh
            from carbu.tickets where structure_id = p_structure and annule_le is null and quand >= a and quand < b
          union all select quand, vehicule_id, type, montant, coalesce(tva, 0), 0, 0, 0
            from carbu.frais where structure_id = p_structure and annule_le is null and quand >= a and quand < b
          union all select jour + time '12:00', vehicule_id, 'recharge', round(kwh * prix_kwh, 2), 0, 0, 0, kwh
            from carbu.recharges where structure_id = p_structure and annule_le is null and jour + time '12:00' >= a and jour + time '12:00' < b
          union all select fait_le, vehicule_id, 'entretien', cout, coalesce(tva, 0), 0, 0, 0
            from carbu.entretiens where structure_id = p_structure and cout > 0 and fait_le >= a and fait_le < b) d
        group by 1, 2, 3) y
      join carbu.vehicules v on v.id = y.vehicule_id));
end $$;

/* ------------------------------ Clés et frais personnels -------------------- */

-- Où sont les clés : chacun dans l'équipe peut le dire.
create or replace function public.pro_cles(p_vehicule uuid, p_cles text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule and actif;
  perform carbu.moi(v_structure);
  update carbu.vehicules set cles = left(trim(coalesce(p_cles, '')), 80), cles_le = now() where id = p_vehicule;
end $$;

create or replace function public.pro_ik(p_structure uuid, p_jour date, p_km numeric, p_cv int, p_electrique boolean, p_motif text) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if p_jour is null or p_jour > current_date + 1 or p_jour < current_date - 400 then raise exception 'La date du justificatif n''est pas valable.'; end if;
  if p_km is null or p_km <= 0 or p_km > 5000 then raise exception 'Indiquez les kilomètres parcourus.'; end if;
  if p_cv is null or p_cv not between 1 and 60 then raise exception 'Indiquez la puissance fiscale (chevaux, CV).'; end if;
  insert into carbu.ik (structure_id, membre_id, jour, km, cv, electrique, motif)
    values (p_structure, moi.id, p_jour, p_km, p_cv, coalesce(p_electrique, false), left(trim(coalesce(p_motif, '')), 120));
end $$;

create or replace function public.pro_recharge(p_vehicule uuid, p_jour date, p_kwh numeric, p_prix numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.vehicules; moi carbu.membres;
begin
  select * into v from carbu.vehicules where id = p_vehicule and actif;
  moi := carbu.moi(v.structure_id);
  if v.carburant <> 'Électrique' and v.carburant2 is distinct from 'Électrique' then raise exception 'Ce véhicule ne se recharge pas.'; end if;
  if p_jour is null or p_jour > current_date + 1 or p_jour < current_date - 400 then raise exception 'La date du justificatif n''est pas valable.'; end if;
  if p_kwh is null or p_kwh <= 0 or p_kwh > 500 then raise exception 'Indiquez le nombre de kWh.'; end if;
  if p_prix is null or p_prix <= 0 or p_prix > 10 then raise exception 'Indiquez le prix du kWh.'; end if;
  insert into carbu.recharges (structure_id, membre_id, vehicule_id, jour, kwh, prix_kwh) values (v.structure_id, moi.id, v.id, p_jour, p_kwh, p_prix);
end $$;

-- Chacun annule les siens ; la comptabilité, tous ceux de l'équipe.
create or replace function public.pro_annuler_perso(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; m uuid; moi carbu.membres;
begin
  select structure_id, membre_id into s, m from (select structure_id, membre_id from carbu.ik where id = p_id
    union all select structure_id, membre_id from carbu.recharges where id = p_id) x;
  moi := carbu.moi(s);
  if m <> moi.id and not carbu.peut(moi, 'comptabilite') then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  update carbu.ik set annule_le = coalesce(annule_le, now()) where id = p_id;
  update carbu.recharges set annule_le = coalesce(annule_le, now()) where id = p_id;
end $$;

-- Indemnités, recharges et kilomètres personnels d'une année : les siens, ou ceux de toute l'équipe pour la comptabilité.
create or replace function public.pro_perso(p_structure uuid, p_annee int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); tous boolean := carbu.peut(moi, 'comptabilite');
begin
  if p_annee is null or p_annee not between 2000 and 2100 then raise exception 'Choisissez une année.'; end if;
  return jsonb_build_object(
    'ik', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nom', m.nom, 'membre', m.id, 'jour', i.jour, 'km', i.km, 'cv', i.cv, 'electrique', i.electrique, 'motif', i.motif) order by i.jour desc), '[]')
      from carbu.ik i join carbu.membres m on m.id = i.membre_id
      where i.structure_id = p_structure and i.annule_le is null and extract(year from i.jour) = p_annee and (tous or i.membre_id = moi.id)),
    'recharges', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'nom', m.nom, 'membre', m.id, 'jour', r.jour, 'kwh', r.kwh, 'prix', r.prix_kwh, 'plaque', v.plaque) order by r.jour desc), '[]')
      from carbu.recharges r join carbu.membres m on m.id = r.membre_id join carbu.vehicules v on v.id = r.vehicule_id
      where r.structure_id = p_structure and r.annule_le is null and extract(year from r.jour) = p_annee and (tous or r.membre_id = moi.id)),
    'perso', (select coalesce(jsonb_agg(jsonb_build_object('nom', x.nom, 'plaque', x.plaque, 'km', x.km) order by x.nom, x.plaque), '[]') from (
      select m.nom, v.plaque, sum(a.km_perso) as km from carbu.attributions a join carbu.membres m on m.id = a.membre_id join carbu.vehicules v on v.id = a.vehicule_id
      where a.structure_id = p_structure and a.km_perso > 0 and extract(year from a.debut) = p_annee and (tous or a.membre_id = moi.id)
      group by m.nom, v.plaque) x),
    -- Pour les taxes annuelles : jours où chaque véhicule a servi, et kilomètres.
    'usage', case when tous then (select coalesce(jsonb_agg(jsonb_build_object('plaque', v.plaque, 'nom', v.nom, 'type', v.type, 'carburant', v.carburant,
        'carburant2', v.carburant2, 'critair', v.critair, 'jours', u.jours, 'km', u.km) order by v.plaque), '[]')
      from carbu.vehicules v left join lateral (select
        (select count(distinct d::date) from carbu.attributions a, generate_series(greatest(a.debut, make_date(p_annee, 1, 1))::date,
            least(coalesce(a.fin, now()), make_date(p_annee, 12, 31))::date, interval '1 day') d
          where a.vehicule_id = v.id and a.debut < make_date(p_annee + 1, 1, 1) and coalesce(a.fin, now()) >= make_date(p_annee, 1, 1)) as jours,
        (select sum(coalesce(a.km_fin, a.km_debut) - a.km_debut) from carbu.attributions a
          where a.vehicule_id = v.id and extract(year from a.debut) = p_annee) as km) u on true
      where v.structure_id = p_structure and (v.actif or u.jours > 0)) end);
end $$;

/* ------------------------------ Missions et contrôle de départ -------------- */

-- Garde seulement les points prévus par l'entreprise : {"ok": [...], "ko": [...], "note": "..."}.
create or replace function carbu.controle_depart(p_structure uuid, p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p is null or jsonb_typeof(p) <> 'object' then null else jsonb_build_object(
    'ok', (select coalesce(jsonb_agg(v), '[]') from jsonb_array_elements_text(case when jsonb_typeof(p->'ok') = 'array' then p->'ok' else '[]' end) e(v)
      where v in (select unnest(controle) from carbu.structures where id = p_structure)),
    'ko', (select coalesce(jsonb_agg(v), '[]') from jsonb_array_elements_text(case when jsonb_typeof(p->'ko') = 'array' then p->'ko' else '[]' end) e(v)
      where v in (select unnest(controle) from carbu.structures where id = p_structure)),
    'note', left(trim(coalesce(p->>'note', '')), 300)) end
$$;

create or replace function public.pro_mission(p_structure uuid, p_id uuid, p_jour date, p_membre uuid, p_vehicule uuid, p_titre text,
  p_adresse text, p_detail text, p_heure text, p_ordre int default 0) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform carbu.exiger(p_structure, 'trajets');
  if length(trim(coalesce(p_titre, ''))) < 2 then raise exception 'Indiquez le client ou le lieu.'; end if;
  if p_jour is null or p_jour < current_date - 1 or p_jour > current_date + 366 then raise exception 'Choisissez le jour.'; end if;
  if p_membre is not null and not exists (select 1 from carbu.membres where id = p_membre and structure_id = p_structure and actif) then raise exception 'Choisissez la personne.'; end if;
  if p_vehicule is not null and not exists (select 1 from carbu.vehicules where id = p_vehicule and structure_id = p_structure and actif) then raise exception 'Choisissez le véhicule.'; end if;
  if p_id is null then
    insert into carbu.missions (structure_id, jour, ordre, membre_id, vehicule_id, titre, adresse, detail, heure)
      values (p_structure, p_jour, coalesce(p_ordre, 0), p_membre, p_vehicule, trim(p_titre), left(trim(coalesce(p_adresse, '')), 200),
        left(trim(coalesce(p_detail, '')), 500), left(trim(coalesce(p_heure, '')), 20));
  else
    update carbu.missions set jour = p_jour, ordre = coalesce(p_ordre, ordre), membre_id = p_membre, vehicule_id = p_vehicule, titre = trim(p_titre),
      adresse = left(trim(coalesce(p_adresse, '')), 200), detail = left(trim(coalesce(p_detail, '')), 500), heure = left(trim(coalesce(p_heure, '')), 20)
      where id = p_id and structure_id = p_structure;
  end if;
end $$;

-- Le conducteur prévu, ou un chef, coche la mission. Une mission sans personne peut être faite par n'importe qui.
create or replace function public.pro_mission_faite(p_id uuid, p_fait boolean, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare x carbu.missions; moi carbu.membres;
begin
  select * into x from carbu.missions where id = p_id for update;
  moi := carbu.moi(x.structure_id);
  if x.membre_id is not null and x.membre_id <> moi.id and not carbu.peut(moi, 'trajets') then raise exception 'Cette mission n''est pas la vôtre.'; end if;
  update carbu.missions set fait_le = case when p_fait then coalesce(fait_le, now()) end, fait_par = case when p_fait then moi.id end,
    note = left(trim(coalesce(p_note, note)), 300) where id = p_id;
end $$;

create or replace function public.pro_supprimer_mission(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.missions where id = p_id;
  perform carbu.exiger(v_structure, 'trajets');
  delete from carbu.missions where id = p_id;
end $$;

/* ------------------------------ Suppression --------------------------------- */

create or replace function public.pro_supprimer_structure(p_structure uuid, p_nom text) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if moi.role <> 'patron' then raise exception 'Seul le responsable peut supprimer la structure.'; end if;
  if not exists (select 1 from carbu.structures where id = p_structure and lower(nom) = lower(trim(p_nom))) then
    raise exception 'Le nom ne correspond pas.';
  end if;
  perform set_config('carbu.purge', 'oui', true);
  delete from carbu.structures where id = p_structure;
  perform set_config('carbu.purge', '', true);
end $$;

create or replace function public.pro_supprimer_compte() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if exists (select 1 from carbu.membres where user_id = auth.uid() and role = 'patron') then
    raise exception 'Supprimez d''abord votre structure.';
  end if;
  if exists (select 1 from carbu.attributions a join carbu.membres m on m.id = a.membre_id where m.user_id = auth.uid() and a.fin is null) then
    raise exception 'Vous avez encore un véhicule. Terminez d''abord votre trajet.';
  end if;
  perform carbu.signaler_depart(id) from carbu.membres where user_id = auth.uid();
  delete from carbu.habilitations where membre_id in (select id from carbu.membres where user_id = auth.uid());
  delete from carbu.reservations where fin > now() and membre_id in (select id from carbu.membres where user_id = auth.uid());
  update carbu.membres set actif = false where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

/* ------------------------------ Atelier ------------------------------------- */

-- p_id null : nouvelle voiture. p_fiche null : on l'efface.
create or replace function public.pro_atelier(p_structure uuid, p_id uuid, p_statut text, p_fiche jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v jsonb;
begin
  if not (carbu.peut(moi, 'entretien') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_fiche is null then delete from carbu.atelier where id = p_id and structure_id = p_structure; return; end if;
  -- Seuls les champs connus et remplis sont gardés.
  select coalesce(jsonb_object_agg(key, left(trim(value), case when key in ('panne', 'travaux', 'pieces', 'note', 'options') then 800 else 80 end)), '{}') into v
    from jsonb_each_text(p_fiche) where trim(coalesce(value, '')) <> ''
      and key in ('plaque', 'marque', 'modele', 'version', 'vin', 'carrosserie', 'couleur', 'portes', 'places', 'circulation', 'km',
        'energie', 'moteur', 'boite', 'ch', 'cv', 'conso', 'co2', 'critair', 'proprietaires', 'ct', 'carnet', 'cles', 'etat', 'pneus', 'options', 'garantie',
        'prix', 'achat', 'acompte', 'emplacement', 'panne', 'travaux', 'pieces', 'client', 'tel', 'prevu', 'note');
  if p_id is null then
    if (select count(*) from carbu.atelier where structure_id = p_structure) >= 2000 then raise exception 'L''atelier est plein. Supprimez d''anciennes voitures.'; end if;
    insert into carbu.atelier (structure_id, statut, fiche, par) values (p_structure, p_statut, v, moi.id);
  else
    update carbu.atelier set statut = p_statut, fiche = v, par = moi.id, maj = now() where id = p_id and structure_id = p_structure;
  end if;
end $$;

/* ------------------------------ Compte d'un particulier ---------------------- */

-- Renvoie null s'il n'y a rien ; sans les données si l'appareil a déjà cette version.
create or replace function public.pro_perso_lire(p_version int default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  return (select jsonb_build_object('version', version, 'maj', maj, 'donnees', case when version is distinct from p_version then donnees end)
    from carbu.sauvegardes where user_id = auth.uid());
end $$;

-- p_version : version connue de l'appareil. Renvoie la nouvelle, ou null si un autre appareil a écrit entre-temps.
create or replace function public.pro_perso_ecrire(p_donnees text, p_version int) returns int
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if p_donnees is null or length(p_donnees) > 2500000 then raise exception 'Vos données sont trop lourdes pour le compte. Retirez des photos de cartes de fidélité.'; end if;
  perform p_donnees::jsonb;
  insert into carbu.sauvegardes (user_id, donnees) values (auth.uid(), p_donnees) on conflict (user_id) do nothing returning version into v;
  if v is null then
    update carbu.sauvegardes set donnees = p_donnees, version = version + 1, maj = now()
      where user_id = auth.uid() and version = p_version returning version into v;
  end if;
  return v;
end $$;

create or replace function public.pro_perso_effacer() returns void
language sql security definer set search_path = '' as $$ delete from carbu.sauvegardes where user_id = auth.uid() $$;

create or replace function carbu.purger_photos() returns void
language sql security definer set search_path = '' as $$
  delete from carbu.fichiers f using carbu.attributions a
    where a.id = f.attribution_id and a.litige_le is null and f.cree_le < now() - interval '30 days'
$$;

-- Efface trajets, historique et messages de plus de 12 mois, et les photos d'état des lieux de plus de 30 jours.
-- Un litige en cours garde tout. Les tickets et les frais restent, pour la comptabilité.
create or replace function carbu.purger() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('carbu.purge', 'oui', true);
  delete from carbu.attributions where fin < now() - interval '12 months' and litige_le is null;
  perform carbu.purger_photos();
  delete from carbu.fichiers where usage = 'frais' and cree_le < now() - interval '13 months';
  delete from carbu.reservations where fin < now() - interval '12 months';
  delete from carbu.absences where au < current_date - 60;
  delete from carbu.materiel where coalesce(rendu_le, desactive_le) < now() - interval '12 months';
  delete from carbu.messages where cree_le < now() - interval '12 months';
  delete from carbu.missions where jour < current_date - 365;
  delete from carbu.rendez_vous where jour < current_date - 365;
  -- Location : photos 4 mois après le retour (sauf litige), contrats 5 ans, clients 3 ans après le dernier contact.
  delete from carbu.fichiers f using carbu.locations l where l.id = f.location_id and not l.litige and l.rendu_le < now() - interval '120 days';
  delete from carbu.locations where coalesce(rendu_le, annule_le, fin) < now() - interval '5 years' and not litige;
  delete from carbu.clients c where vu_le < now() - interval '3 years'
    and not exists (select 1 from carbu.locations l where l.client_id = c.id and l.rendu_le is null and l.annule_le is null);
  delete from carbu.ticket_photos where cree_le < now() - interval '13 months';
  perform set_config('carbu.purge', '', true);
end $$;

-- Chaque prise de véhicule déclenche le ménage, environ une fois sur cinquante.
create or replace function carbu.purge_occasionnelle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform carbu.purger_photos(); -- à chaque prise : la limite de 30 jours est tenue
  if random() < 0.02 then perform carbu.purger(); end if;
  return null;
end $$;
drop trigger if exists attributions_purge on carbu.attributions;
create trigger attributions_purge after insert on carbu.attributions
  for each statement execute function carbu.purge_occasionnelle();

/* ------------------------------ Signalements des conducteurs --------------- */

create or replace function carbu.empreinte(p text) returns text
language sql stable security definer set search_path = '' as $$
  select md5(p || (select sel from carbu.secret))
$$;

-- Durée de vie d'un signalement, selon son sujet.
create or replace function carbu.duree(p_sujet text) returns interval
language sql immutable set search_path = '' as $$
  select case p_sujet when 'carburant' then interval '12 hours' when 'station' then interval '24 hours'
    when 'prix' then interval '7 days' else interval '365 days' end
$$;

create or replace function carbu.compter(p_cle text, p_max_heure int, p_max_jour int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_heure int; v_jour int;
begin
  insert into carbu.envois as e (cle) values (p_cle)
    on conflict (cle, heure) do update set n = e.n + 1 returning n into v_heure;
  select sum(n) into v_jour from carbu.envois where cle = p_cle and heure > now() - interval '24 hours';
  if v_heure > p_max_heure or v_jour > p_max_jour then
    raise exception 'Trop de signalements en peu de temps. Réessayez plus tard.';
  end if;
end $$;

create or replace function public.fx_signaler(p_station text, p_sujet text, p_objet text, p_oui boolean, p_auteur uuid,
  p_prix numeric default null, p_devise text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ip text; e json; v_auteur text;
begin
  if p_auteur is null or p_oui is null or coalesce(p_station, '') !~ '^[A-Za-z0-9:_-]{1,40}$' then raise exception 'Signalement invalide.'; end if;
  if p_sujet in ('carburant', 'prix') then
    if coalesce(p_objet, '') not in ('Gazole', 'SP95', 'E10', 'E85', 'SP98', 'GPLc') then raise exception 'Signalement invalide.'; end if;
  elsif p_sujet = 'carte' then
    if coalesce(p_objet, '') not in ('dkv', 'uta', 'total', 'esso', 'shell', 'routex', 'eurowag', 'as24', 'especes') then raise exception 'Signalement invalide.'; end if;
  elsif p_sujet in ('station', 'adblue') then
    if coalesce(p_objet, '') <> '' then raise exception 'Signalement invalide.'; end if;
  else raise exception 'Signalement invalide.';
  end if;
  if p_sujet = 'prix' and (p_prix is null or p_devise is null or p_prix <= 0 or p_prix >= 1000000 or p_devise !~ '^[A-Z]{3}$'
    or (p_devise = 'EUR' and p_prix not between 0.4 and 4) or (p_devise = 'USD' and p_prix not between 0.2 and 15)) then
    raise exception 'Ce prix ne semble pas possible. Vérifiez-le.';
  end if;

  begin
    e := nullif(current_setting('request.headers', true), '')::json;
  exception when others then e := null;
  end;
  v_ip := coalesce(e->>'cf-connecting-ip', trim(split_part(e->>'x-forwarded-for', ',', 1)), '');
  v_auteur := carbu.empreinte('a' || p_auteur::text);
  perform carbu.compter('a' || v_auteur, 20, 60);
  -- Un opérateur mobile partage une adresse entre beaucoup de clients : la limite par adresse est donc plus haute.
  if v_ip <> '' then perform carbu.compter('i' || carbu.empreinte('i' || v_ip), 60, 200); end if;
  perform carbu.compter('total', 3000, 20000);

  insert into carbu.signalements (station, sujet, objet, auteur, oui, prix, devise)
    values (p_station, p_sujet, coalesce(p_objet, ''), v_auteur, p_oui,
      case when p_sujet = 'prix' then p_prix end, case when p_sujet = 'prix' then p_devise end)
    on conflict (station, sujet, objet, auteur)
    do update set oui = excluded.oui, prix = excluded.prix, devise = excluded.devise, quand = now();

  if random() < 0.02 then perform carbu.purger_signalements(); end if;
end $$;

-- Résumé pour les stations affichées : jamais qui a signalé, seulement combien et quand.
create or replace function public.fx_lire(p_stations text[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select station, sujet, objet,
      count(*) filter (where oui)::int as pour,
      count(*) filter (where not oui)::int as contre,
      max(quand) as quand,
      -- La médiane résiste à un prix farfelu dès qu'il y a 3 avis.
      case when sujet = 'prix' then percentile_disc(0.5) within group (order by prix) end as prix,
      case when sujet = 'prix' then mode() within group (order by devise) end as devise
    from carbu.signalements
    where station = any (p_stations[1:200]) and quand > now() - carbu.duree(sujet)
    group by station, sujet, objet
  ) x
$$;

create or replace function carbu.purger_signalements() returns void
language sql security definer set search_path = '' as $$
  delete from carbu.signalements where quand < now() - carbu.duree(sujet);
  delete from carbu.envois where heure < now() - interval '25 hours';
$$;

/* ------------------------------ Location et prêt de véhicule ----------------- */

-- Les clients sont vus par le planning (location) ou par l'entretien (garage).
create or replace function carbu.exiger_clients(p_structure uuid) returns carbu.membres
language plpgsql stable security definer set search_path = '' as $$
declare m carbu.membres := carbu.moi(p_structure);
begin
  if not (carbu.peut(m, 'trajets') or carbu.peut(m, 'entretien')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  return m;
end $$;

drop function if exists public.pro_client(uuid, uuid, text, text, text, text, text);
drop function if exists public.pro_client(uuid, uuid, text, text, text, text, text, text, date);
create or replace function public.pro_client(p_structure uuid, p_id uuid, p_nom text, p_telephone text, p_email text, p_adresse text, p_note text default '',
  p_permis text default '', p_permis_le date default null, p_rappels boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform carbu.exiger_clients(p_structure);
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Indiquez le nom du client.'; end if;
  if p_permis_le > current_date or p_permis_le < date '1940-01-01' then raise exception 'La date du permis n''est pas valable.'; end if;
  if trim(coalesce(p_email, '')) <> '' and trim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Cette adresse email n''est pas valable.'; end if;
  if p_id is null then
    if (select count(*) from carbu.clients where structure_id = p_structure) >= 20000 then raise exception 'Trop de clients enregistrés.'; end if;
    insert into carbu.clients (structure_id, nom, telephone, email, adresse, note, permis, permis_le, rappels)
      values (p_structure, left(trim(p_nom), 120), left(trim(coalesce(p_telephone, '')), 30), left(lower(trim(coalesce(p_email, ''))), 120),
        left(trim(coalesce(p_adresse, '')), 300), left(trim(coalesce(p_note, '')), 500), left(upper(trim(coalesce(p_permis, ''))), 30), p_permis_le, coalesce(p_rappels, true)) returning id into v_id;
  else
    update carbu.clients set nom = left(trim(p_nom), 120), telephone = left(trim(coalesce(p_telephone, '')), 30), email = left(lower(trim(coalesce(p_email, ''))), 120),
      adresse = left(trim(coalesce(p_adresse, '')), 300), note = left(trim(coalesce(p_note, '')), 500), vu_le = now(),
      permis = left(upper(trim(coalesce(p_permis, ''))), 30), permis_le = p_permis_le, rappels = coalesce(p_rappels, true)
      where id = p_id and structure_id = p_structure returning id into v_id;
    if v_id is null then raise exception 'Client introuvable.'; end if;
  end if;
  return v_id;
end $$;

-- Droit à l'effacement : la fiche part. Les contrats signés gardent leur copie jusqu'à leur effacement, au bout de 5 ans.
create or replace function public.pro_supprimer_client(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.clients where id = p_id;
  perform carbu.exiger_clients(v_structure);
  delete from carbu.clients where id = p_id;
end $$;

create or replace function carbu.ma_location(p_id uuid) returns carbu.locations
language plpgsql security definer set search_path = '' as $$
declare l carbu.locations;
begin
  select * into l from carbu.locations where id = p_id for update;
  if not found then raise exception 'Contrat introuvable.'; end if;
  perform carbu.exiger(l.structure_id, 'trajets');
  return l;
end $$;

drop function if exists public.pro_location(uuid, uuid, uuid, uuid, text, timestamptz, timestamptz, numeric, numeric, int, numeric, numeric, numeric, text);
create or replace function public.pro_location(p_structure uuid, p_id uuid, p_vehicule uuid, p_client uuid, p_type text, p_debut timestamptz, p_fin timestamptz,
  p_prix numeric, p_caution numeric, p_km_inclus int, p_prix_km numeric, p_prix_retard numeric, p_prix_litre numeric, p_conditions text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.exiger(p_structure, 'trajets'); c carbu.clients; l carbu.locations; v_id uuid; gene record;
begin
  if p_type not in ('location', 'pret') then raise exception 'Choisissez location ou prêt.'; end if;
  if not exists (select 1 from carbu.vehicules where id = p_vehicule and structure_id = p_structure and actif) then raise exception 'Choisissez le véhicule.'; end if;
  select * into c from carbu.clients where id = p_client and structure_id = p_structure;
  if not found then raise exception 'Choisissez le client.'; end if;
  if p_debut is null or p_fin is null or p_fin <= p_debut then raise exception 'La fin doit être après le début.'; end if;
  if p_fin > p_debut + interval '3 years' then raise exception 'Un contrat dure 3 ans au plus.'; end if;
  if p_debut < now() - interval '2 days' and p_id is null then raise exception 'Le début ne peut pas être passé de plus de 2 jours.'; end if;
  if least(p_prix, p_caution, p_prix_km, p_prix_retard, p_prix_litre) < 0 or p_km_inclus < 0 then raise exception 'Les montants ne peuvent pas être négatifs.'; end if;
  if greatest(p_prix, p_caution) > 1000000 or greatest(p_prix_km, p_prix_retard, p_prix_litre) > 10000 then raise exception 'Ce montant semble trop élevé.'; end if;
  select x.numero, x.debut, coalesce(x.rendu_le, x.fin) as fin into gene from carbu.locations x
    where x.vehicule_id = p_vehicule and x.annule_le is null and x.id is distinct from p_id
      and tstzrange(x.debut, case when x.rendu_le is not null then x.rendu_le when x.parti_le is not null then greatest(x.fin, now()) else x.fin end) && tstzrange(p_debut, p_fin)
    limit 1;
  if found then
    raise exception 'Ce véhicule est déjà prévu sur le contrat n° % (du % au %).', gene.numero,
      to_char(gene.debut at time zone 'Europe/Paris', 'DD/MM HH24:MI'), to_char(gene.fin at time zone 'Europe/Paris', 'DD/MM HH24:MI');
  end if;
  if p_id is null then
    perform 1 from carbu.structures where id = p_structure for update; -- un numéro chacun, sans trou ni doublon
    insert into carbu.locations (structure_id, numero, type, vehicule_id, client_id, client, debut, fin, prix, caution, km_inclus, prix_km, prix_retard, prix_litre, conditions, cree_par)
      values (p_structure, coalesce((select max(numero) from carbu.locations where structure_id = p_structure), 0) + 1, p_type, p_vehicule, c.id,
        jsonb_build_object('nom', c.nom, 'telephone', c.telephone, 'email', c.email, 'adresse', c.adresse, 'permis', c.permis, 'permis_le', c.permis_le), p_debut, p_fin, p_prix, p_caution, p_km_inclus,
        p_prix_km, p_prix_retard, p_prix_litre, left(trim(coalesce(p_conditions, '')), 3000), moi.id) returning id into v_id;
  else
    l := carbu.ma_location(p_id);
    if l.structure_id <> p_structure then raise exception 'Contrat introuvable.'; end if;
    if l.parti_le is not null or l.annule_le is not null then raise exception 'Ce contrat est signé : il ne peut plus changer.'; end if;
    update carbu.locations set type = p_type, vehicule_id = p_vehicule, client_id = c.id,
      client = jsonb_build_object('nom', c.nom, 'telephone', c.telephone, 'email', c.email, 'adresse', c.adresse, 'permis', c.permis, 'permis_le', c.permis_le),
      debut = p_debut, fin = p_fin, prix = p_prix, caution = p_caution, km_inclus = p_km_inclus, prix_km = p_prix_km, prix_retard = p_prix_retard,
      prix_litre = p_prix_litre, conditions = left(trim(coalesce(p_conditions, '')), 3000) where id = p_id returning id into v_id;
  end if;
  update carbu.clients set vu_le = now() where id = c.id;
  return v_id;
end $$;

-- Photos du véhicule au départ ou au retour : [{"vue": "avant", "image": "data:image/jpeg…"}].
create or replace function carbu.garder_etat_location(l carbu.locations, p_usage text, p_photos jsonb, p_membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f jsonb; d record; v_regle text;
begin
  select etat_photos into v_regle from carbu.vehicules where id = l.vehicule_id;
  -- Comme les grands loueurs : le tour du véhicule en 8 photos, l'intérieur, le coffre, le compteur, et jusqu'à 4 gros plans de dégâts.
  for f in select * from jsonb_array_elements(case when jsonb_typeof(p_photos) = 'array' then p_photos else '[]' end) limit 16 loop
    if coalesce(f->>'vue', '') not in ('avant', 'avant_gauche', 'gauche', 'arriere_gauche', 'arriere', 'arriere_droit', 'droite', 'avant_droit',
      'interieur', 'interieur_arriere', 'coffre', 'compteur', 'detail1', 'detail2', 'detail3', 'detail4') then raise exception 'Photo inconnue.'; end if;
    select * into d from carbu.decoder(f->>'image', false);
    perform carbu.verifier_place(l.structure_id, length(d.donnees));
    insert into carbu.fichiers (structure_id, location_id, membre_id, usage, type, mime, donnees, taille)
      values (l.structure_id, l.id, p_membre, p_usage, f->>'vue', d.mime, d.donnees, length(d.donnees))
      on conflict (location_id, usage, type) where location_id is not null do nothing;
  end loop;
  if v_regle = 'obligatoires' and (select count(*) from carbu.fichiers where location_id = l.id and usage = p_usage and type not like 'detail%') < 12 then
    raise exception 'Prenez les 12 photos du véhicule.';
  end if;
end $$;

create or replace function carbu.signature(p text) returns bytea
language plpgsql immutable set search_path = '' as $$
declare d record;
begin
  if p is null or p = '' then return null; end if;
  select * into d from carbu.decoder(p, false);
  if length(d.donnees) > 150000 then raise exception 'La signature est trop lourde. Recommencez.'; end if;
  return d.donnees;
end $$;

create or replace function public.pro_location_depart(p_id uuid, p_km int, p_niveau int, p_permis boolean, p_caution_prise boolean, p_signature text,
  p_photos jsonb default null, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare l carbu.locations := carbu.ma_location(p_id); v carbu.vehicules; moi carbu.membres := carbu.moi(l.structure_id); qui text;
begin
  if l.annule_le is not null then raise exception 'Ce contrat est annulé.'; end if;
  if l.parti_le is not null then raise exception 'Les clés sont déjà remises.'; end if;
  if l.debut > now() + interval '1 day' then raise exception 'Ce contrat commence le %.', to_char(l.debut at time zone 'Europe/Paris', 'DD/MM à HH24:MI'); end if;
  select * into v from carbu.vehicules where id = l.vehicule_id for update;
  if v.statut in ('panne', 'hors_service') then raise exception 'Ce véhicule est noté en panne ou hors service.'; end if;
  select m.nom into qui from carbu.attributions a join carbu.membres m on m.id = a.membre_id where a.vehicule_id = v.id and a.fin is null;
  if found then raise exception 'Ce véhicule est pris par %. Il doit d''abord être déposé.', qui; end if;
  if exists (select 1 from carbu.locations where vehicule_id = v.id and parti_le is not null and rendu_le is null and annule_le is null) then
    raise exception 'Ce véhicule est déjà chez un client.';
  end if;
  perform carbu.verifier_km(v, p_km);
  if p_niveau is null or p_niveau not between 0 and 8 then raise exception 'Indiquez le niveau de carburant ou de batterie.'; end if;
  if not coalesce(p_permis, false) then raise exception 'Vérifiez le permis de conduire du client avant de remettre les clés.'; end if;
  if coalesce(p_signature, '') = '' then raise exception 'Le client doit signer le contrat.'; end if;
  update carbu.locations set parti_le = now(), km_depart = p_km, niveau_depart = p_niveau, permis_verifie = true,
    caution_statut = case when coalesce(p_caution_prise, false) and coalesce(caution, 0) > 0 then 'prise' else 'aucune' end,
    signature_depart = carbu.signature(p_signature), note_depart = left(trim(coalesce(p_note, '')), 1000)
    where id = l.id returning * into l;
  perform carbu.garder_etat_location(l, 'loc_depart', p_photos, moi.id);
  update carbu.vehicules set km = p_km where id = v.id;
  update carbu.clients set vu_le = now() where id = l.client_id;
end $$;

-- Frais calculés tout seuls au retour : kilomètres en trop, carburant manquant, retard (1 heure de tolérance, puis par jour commencé).
create or replace function carbu.frais_location(l carbu.locations, p_km int, p_niveau int, p_rendu timestamptz, p_reservoir numeric) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare r jsonb := '[]'; n numeric;
begin
  if l.km_inclus is not null and coalesce(l.prix_km, 0) > 0 then
    n := (p_km - l.km_depart) - l.km_inclus;
    if n > 0 then r := r || jsonb_build_object('type', 'km', 'quantite', n, 'montant', round(n * l.prix_km, 2)); end if;
  end if;
  if coalesce(l.prix_litre, 0) > 0 and coalesce(p_reservoir, 0) > 0 and p_niveau < l.niveau_depart then
    n := round((l.niveau_depart - p_niveau) * p_reservoir / 8.0, 1);
    r := r || jsonb_build_object('type', 'carburant', 'quantite', n, 'montant', round(n * l.prix_litre, 2));
  end if;
  if coalesce(l.prix_retard, 0) > 0 and p_rendu > l.fin + interval '1 hour' then
    n := ceil(extract(epoch from p_rendu - l.fin) / 86400.0);
    r := r || jsonb_build_object('type', 'retard', 'quantite', n, 'montant', round(n * l.prix_retard, 2));
  end if;
  return r;
end $$;

create or replace function public.pro_location_retour(p_id uuid, p_km int, p_niveau int, p_autres jsonb, p_caution_statut text, p_retenue numeric,
  p_signature text default null, p_photos jsonb default null, p_note text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l carbu.locations := carbu.ma_location(p_id); v carbu.vehicules; moi carbu.membres := carbu.moi(l.structure_id); auto jsonb; autres jsonb := '[]'; x jsonb; total numeric;
begin
  if l.parti_le is null or l.annule_le is not null then raise exception 'Les clés n''ont pas été remises sur ce contrat.'; end if;
  if l.rendu_le is not null then raise exception 'Ce véhicule est déjà rendu.'; end if;
  select * into v from carbu.vehicules where id = l.vehicule_id for update;
  if p_km is null or p_km < l.km_depart then raise exception 'Le kilométrage ne peut pas être inférieur au départ (% km).', l.km_depart; end if;
  if p_km > l.km_depart + 50000 then raise exception 'Ce kilométrage semble trop élevé. Départ : % km.', l.km_depart; end if;
  if p_niveau is null or p_niveau not between 0 and 8 then raise exception 'Indiquez le niveau de carburant ou de batterie.'; end if;
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p_autres) = 'array' then p_autres else '[]' end) limit 10 loop
    if coalesce(x->>'type', '') not in ('degats', 'nettoyage', 'autre') then raise exception 'Frais inconnu.'; end if;
    if (x->>'montant')::numeric is null or (x->>'montant')::numeric <= 0 or (x->>'montant')::numeric > 100000 then raise exception 'Indiquez le montant des frais.'; end if;
    autres := autres || jsonb_build_object('type', x->>'type', 'libelle', left(trim(coalesce(x->>'libelle', '')), 120), 'montant', round((x->>'montant')::numeric, 2));
  end loop;
  auto := carbu.frais_location(l, p_km, p_niveau, now(), v.reservoir);
  select coalesce(sum((e->>'montant')::numeric), 0) into total from jsonb_array_elements(auto || autres) e;
  if p_caution_statut not in ('aucune', 'rendue', 'retenue') then raise exception 'Dites ce que devient la caution.'; end if;
  if l.caution_statut = 'prise' and p_caution_statut = 'aucune' then raise exception 'Dites si la caution est rendue ou gardée.'; end if;
  if p_caution_statut = 'retenue' and (p_retenue is null or p_retenue <= 0 or p_retenue > coalesce(l.caution, 0)) then
    raise exception 'La somme gardée doit être entre 0 et la caution (%).', coalesce(l.caution, 0);
  end if;
  update carbu.locations set rendu_le = now(), km_retour = p_km, niveau_retour = p_niveau, frais = auto || autres, total_frais = total,
    caution_statut = case when l.caution_statut = 'prise' then p_caution_statut else 'aucune' end,
    caution_retenue = case when l.caution_statut = 'prise' and p_caution_statut = 'retenue' then round(p_retenue, 2) end,
    signature_retour = carbu.signature(p_signature), note_retour = left(trim(coalesce(p_note, '')), 1000)
    where id = l.id returning * into l;
  perform carbu.garder_etat_location(l, 'loc_retour', p_photos, moi.id);
  update carbu.vehicules set km = greatest(km, p_km) where id = v.id;
  update carbu.clients set vu_le = now() where id = l.client_id;
  return jsonb_build_object('frais', l.frais, 'total', l.total_frais);
end $$;

create or replace function public.pro_location_annuler(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l carbu.locations := carbu.ma_location(p_id);
begin
  if l.parti_le is not null then raise exception 'Les clés sont remises : faites le retour du véhicule.'; end if;
  update carbu.locations set annule_le = now() where id = l.id;
end $$;

-- Un litige garde les photos tant qu'il n'est pas réglé.
create or replace function public.pro_location_litige(p_id uuid, p_litige boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare l carbu.locations := carbu.ma_location(p_id);
begin
  update carbu.locations set litige = coalesce(p_litige, false) where id = l.id;
end $$;

-- Signatures et photos, pour imprimer le contrat.
create or replace function public.pro_location_contrat(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l carbu.locations;
begin
  select * into l from carbu.locations where id = p_id;
  perform carbu.exiger(l.structure_id, 'trajets');
  return jsonb_build_object(
    'signature_depart', case when l.signature_depart is not null then 'data:image/jpeg;base64,' || replace(encode(l.signature_depart, 'base64'), E'\n', '') end,
    'signature_retour', case when l.signature_retour is not null then 'data:image/jpeg;base64,' || replace(encode(l.signature_retour, 'base64'), E'\n', '') end,
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'usage', usage, 'vue', type) order by usage, type), '[]') from carbu.fichiers where location_id = l.id));
end $$;

/* ------------------------------ Garage : voitures des clients, rendez-vous ---- */

drop function if exists public.pro_voiture_client(uuid, uuid, uuid, text, text, date, date, int, text);
create or replace function public.pro_voiture_client(p_structure uuid, p_id uuid, p_client uuid, p_plaque text, p_nom text, p_ct date, p_entretien date,
  p_entretien_km int, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform carbu.exiger_clients(p_structure);
  if not exists (select 1 from carbu.clients where id = p_client and structure_id = p_structure) then raise exception 'Choisissez le client.'; end if;
  if trim(coalesce(p_plaque, '')) = '' and trim(coalesce(p_nom, '')) = '' then raise exception 'Indiquez la plaque ou le modèle.'; end if;
  if p_entretien_km < 0 or p_entretien_km > 3000000 then raise exception 'Ce kilométrage n''est pas valable.'; end if;
  if p_id is null then
    if (select count(*) from carbu.voitures_clients where structure_id = p_structure) >= 30000 then raise exception 'Trop de voitures enregistrées.'; end if;
    insert into carbu.voitures_clients (structure_id, client_id, plaque, nom, ct_le, entretien_le, entretien_km, note)
      values (p_structure, p_client, left(upper(trim(coalesce(p_plaque, ''))), 20), left(trim(coalesce(p_nom, '')), 80), p_ct, p_entretien, p_entretien_km,
        left(trim(coalesce(p_note, '')), 500)) returning id into v_id;
  else
    update carbu.voitures_clients set client_id = p_client, plaque = left(upper(trim(coalesce(p_plaque, ''))), 20), nom = left(trim(coalesce(p_nom, '')), 80),
      ct_le = p_ct, entretien_le = p_entretien, entretien_km = p_entretien_km, note = left(trim(coalesce(p_note, '')), 500),
      -- une nouvelle date : le prochain rappel pourra repartir
      relance_le = case when ct_le is distinct from p_ct or entretien_le is distinct from p_entretien then null else relance_le end
      where id = p_id and structure_id = p_structure returning id into v_id;
    if v_id is null then raise exception 'Voiture introuvable.'; end if;
  end if;
  update carbu.clients set vu_le = now() where id = p_client;
  return v_id;
end $$;

create or replace function public.pro_supprimer_voiture_client(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.voitures_clients where id = p_id;
  perform carbu.exiger_clients(v_structure);
  delete from carbu.voitures_clients where id = p_id;
end $$;

-- Rappel envoyé par le garage lui-même (WhatsApp ou SMS de son téléphone) : on note seulement la date.
create or replace function public.pro_relance(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.voitures_clients where id = p_id;
  perform carbu.exiger_clients(v_structure);
  update carbu.voitures_clients set relance_le = now() where id = p_id;
end $$;

drop function if exists public.pro_rendez_vous(uuid, uuid, uuid, uuid, date, text, text, text, text, text, text);
create or replace function public.pro_rendez_vous(p_structure uuid, p_id uuid, p_client uuid, p_voiture uuid, p_jour date, p_heure text,
  p_nom text, p_telephone text, p_voiture_nom text, p_plaque text, p_travaux text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c carbu.clients; w carbu.voitures_clients; v_id uuid;
begin
  perform carbu.exiger_clients(p_structure);
  if p_jour is null or p_jour < current_date - 1 or p_jour > current_date + 366 then raise exception 'Choisissez le jour.'; end if;
  if p_client is not null then
    select * into c from carbu.clients where id = p_client and structure_id = p_structure;
    if not found then raise exception 'Choisissez le client.'; end if;
  end if;
  if p_voiture is not null then
    select * into w from carbu.voitures_clients where id = p_voiture and structure_id = p_structure;
    if not found then raise exception 'Voiture introuvable.'; end if;
  end if;
  if length(trim(coalesce(c.nom, p_nom, ''))) < 2 then raise exception 'Indiquez le nom du client.'; end if;
  if p_id is null then
    if (select count(*) from carbu.rendez_vous where structure_id = p_structure and jour >= current_date) >= 5000 then raise exception 'Trop de rendez-vous.'; end if;
    insert into carbu.rendez_vous (structure_id, client_id, voiture_id, jour, heure, nom, telephone, voiture, plaque, travaux)
      values (p_structure, c.id, w.id, p_jour, left(trim(coalesce(p_heure, '')), 20), left(trim(coalesce(c.nom, p_nom)), 120),
        left(trim(coalesce(nullif(c.telephone, ''), p_telephone, '')), 30), left(trim(coalesce(nullif(w.nom, ''), p_voiture_nom, '')), 80),
        left(upper(trim(coalesce(nullif(w.plaque, ''), p_plaque, ''))), 20), left(trim(coalesce(p_travaux, '')), 800)) returning id into v_id;
  else
    update carbu.rendez_vous set client_id = c.id, voiture_id = w.id, jour = p_jour, heure = left(trim(coalesce(p_heure, '')), 20), nom = left(trim(coalesce(c.nom, p_nom)), 120),
      telephone = left(trim(coalesce(nullif(c.telephone, ''), p_telephone, '')), 30), voiture = left(trim(coalesce(nullif(w.nom, ''), p_voiture_nom, '')), 80),
      plaque = left(upper(trim(coalesce(nullif(w.plaque, ''), p_plaque, ''))), 20), travaux = left(trim(coalesce(p_travaux, '')), 800)
      where id = p_id and structure_id = p_structure and statut = 'prevu' returning id into v_id;
    if v_id is null then raise exception 'Ce rendez-vous ne peut plus changer.'; end if;
  end if;
  if c.id is not null then update carbu.clients set vu_le = now() where id = c.id; end if;
  return v_id;
end $$;

-- La voiture arrive : elle entre à l'atelier avec ce qu'on sait déjà. Ou le rendez-vous est annulé.
create or replace function public.pro_rdv_statut(p_id uuid, p_statut text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r carbu.rendez_vous; moi carbu.membres; v_atelier uuid; nom text[];
begin
  select * into r from carbu.rendez_vous where id = p_id for update;
  if not found then raise exception 'Rendez-vous introuvable.'; end if;
  moi := carbu.exiger_clients(r.structure_id);
  if p_statut not in ('arrive', 'annule') then raise exception 'Action inconnue.'; end if;
  if r.statut <> 'prevu' then raise exception 'Ce rendez-vous est déjà traité.'; end if;
  if p_statut = 'arrive' then
    if not (carbu.peut(moi, 'entretien') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
    if (select count(*) from carbu.atelier where structure_id = r.structure_id) >= 2000 then raise exception 'L''atelier est plein. Supprimez d''anciennes voitures.'; end if;
    nom := regexp_split_to_array(trim(r.voiture), '\s+');
    insert into carbu.atelier (structure_id, statut, fiche, par)
      values (r.structure_id, 'a_voir', jsonb_strip_nulls(jsonb_build_object('client', nullif(r.nom, ''), 'tel', nullif(r.telephone, ''), 'plaque', nullif(r.plaque, ''),
        'marque', nullif(nom[1], ''), 'modele', nullif(array_to_string(nom[2:], ' '), ''), 'travaux', nullif(r.travaux, ''))), moi.id)
      returning id into v_atelier;
  end if;
  update carbu.rendez_vous set statut = p_statut, atelier_id = v_atelier where id = r.id;
  if r.client_id is not null then update carbu.clients set vu_le = now() where id = r.client_id; end if;
  return v_atelier;
end $$;

/* ------------------------------ Devis et factures ---------------------------- */

create or replace function public.pro_infos_facturation(p_structure uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform carbu.exiger(p_structure, 'equipe');
  if length(coalesce(p->>'logo', '')) > 120000 or (coalesce(p->>'logo', '') <> '' and p->>'logo' !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$') then
    raise exception 'Le logo est trop lourd ou n''est pas une image.';
  end if;
  select coalesce(jsonb_object_agg(key, case when key = 'logo' then value else left(trim(value), case when key in ('mentions', 'conditions', 'penalites') then 800 else 160 end) end), '{}') into v
    from jsonb_each_text(case when jsonb_typeof(p) = 'object' then p else '{}' end) where trim(coalesce(value, '')) <> ''
      and key in ('raison', 'forme', 'siren', 'siret', 'adresse', 'tva_intra', 'rcs', 'capital', 'franchise', 'debits', 'assurance', 'iban', 'bic',
        'delai', 'penalites', 'conditions', 'mentions', 'email', 'telephone', 'logo', 'moyens', 'avis', 'paiement', 'rm', 'mode');
  if v ? 'rm' then v := v || jsonb_build_object('rm', upper(regexp_replace(v->>'rm', '\s', '', 'g'))); end if;
  if v ? 'rm' and v->>'rm' !~ '^(\d{2,3}|2A|2B)$' then raise exception 'Le département du Répertoire des métiers : 2 ou 3 chiffres (ex. 69).'; end if;
  if v ? 'mode' and length(v->>'mode') > 80 then raise exception 'Le mode de paiement est trop long.'; end if;
  if v ? 'avis' and v->>'avis' !~ '^https://[^\s]+$' then raise exception 'Le lien pour les avis doit commencer par https://'; end if;
  if v ? 'paiement' and v->>'paiement' !~ '^https://[^\s]+$' then raise exception 'Le lien de paiement doit commencer par https://'; end if;
  if v ? 'siren' then v := v || jsonb_build_object('siren', regexp_replace(v->>'siren', '\s', '', 'g')); end if;
  if v ? 'siret' then v := v || jsonb_build_object('siret', regexp_replace(v->>'siret', '\s', '', 'g')); end if;
  if v ? 'siren' and v->>'siren' !~ '^\d{9}$' then raise exception 'Le SIREN a 9 chiffres.'; end if;
  if v ? 'siret' and v->>'siret' !~ '^\d{14}$' then raise exception 'Le SIRET a 14 chiffres.'; end if;
  update carbu.structures set facturation = v where id = p_structure;
end $$;

-- Autant de lignes qu'il faut : 500 par document, 300 par modèle.
alter table carbu.ventes drop constraint if exists ventes_lignes_check;
alter table carbu.ventes add constraint ventes_lignes_check check (jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) <= 500);
alter table carbu.modeles drop constraint if exists modeles_lignes_check;
alter table carbu.modeles add constraint modeles_lignes_check check (jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) <= 300);

-- Lignes : [{"designation", "quantite", "unite", "prix_ht", "tva", "remise", "achat", "titre"}]. Les totaux sont toujours calculés ici.
-- « remise » : pourcentage sur la ligne. « achat » : prix d'achat HT, jamais imprimé ni montré au client. « titre » : titre de partie, sans montant.
create or replace function carbu.lignes_vente(p jsonb, p_franchise boolean, out lignes jsonb, out ht numeric, out tva numeric)
language plpgsql immutable set search_path = '' as $$
declare x jsonb; q numeric; pu numeric; t numeric; l numeric; r numeric; a numeric;
begin
  lignes := '[]'; ht := 0; tva := 0;
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) limit 500 loop
    if length(trim(coalesce(x->>'designation', ''))) = 0 then continue; end if;
    if x->>'titre' = 'true' then
      lignes := lignes || jsonb_build_object('designation', left(trim(x->>'designation'), 300), 'titre', true, 'quantite', 0, 'unite', '', 'prix_ht', 0, 'tva', 0, 'total_ht', 0);
      continue;
    end if;
    begin
      q := coalesce((x->>'quantite')::numeric, 1); pu := coalesce((x->>'prix_ht')::numeric, 0); t := case when p_franchise then 0 else coalesce((x->>'tva')::numeric, 0) end;
      r := coalesce(nullif(x->>'remise', '')::numeric, 0); a := nullif(x->>'achat', '')::numeric;
    exception when others then raise exception 'Écrivez les quantités et les prix avec des chiffres.'; end;
    if q = 0 or abs(q) > 100000 or abs(pu) > 1000000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
    if t not in (0, 2.1, 5.5, 8.5, 10, 13, 20) and t not between 0 and 30 then raise exception 'Le taux de TVA n''est pas valable.'; end if;
    if r < 0 or r > 100 then raise exception 'La remise doit être entre 0 et 100 %%.'; end if;
    if a is not null and (a < 0 or a > 1000000) then raise exception 'Le prix d''achat n''est pas valable.'; end if;
    l := round(q * pu * (1 - r / 100), 2);
    lignes := lignes || (jsonb_build_object('designation', left(trim(x->>'designation'), 300), 'quantite', q, 'unite', left(trim(coalesce(x->>'unite', '')), 20),
      'prix_ht', pu, 'tva', t, 'total_ht', l)
      || case when r > 0 then jsonb_build_object('remise', r) else '{}' end || case when a is not null then jsonb_build_object('achat', a) else '{}' end);
    ht := ht + l; tva := tva + round(l * t / 100, 2);
  end loop;
end $$;

drop function if exists public.pro_vente(uuid, uuid, text, uuid, jsonb, jsonb, text, date, date, date, jsonb, text, text, uuid, uuid);
create or replace function public.pro_vente(p_structure uuid, p_id uuid, p_type text, p_client uuid, p_client_libre jsonb, p_lignes jsonb, p_categorie text,
  p_date_prestation date, p_echeance date, p_valable date, p_details jsonb, p_objet text, p_notes text, p_source uuid default null, p_location uuid default null,
  p_conditions jsonb default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.exiger(p_structure, 'comptabilite'); c carbu.clients; cl jsonb; f jsonb; r record; d jsonb; v_id uuid; v carbu.ventes;
  k jsonb := '{}'; x numeric;
begin
  if 'devis' = any(moi.masquer) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_type not in ('devis', 'facture', 'avoir') then raise exception 'Choisissez devis ou facture.'; end if;
  if p_categorie not in ('PS', 'LB', 'LBPS') then raise exception 'Choisissez service, vente de biens ou les deux.'; end if;
  select facturation into f from carbu.structures where id = p_structure;
  if p_client is not null then
    select * into c from carbu.clients where id = p_client and structure_id = p_structure;
    if not found then raise exception 'Choisissez le client.'; end if;
    cl := jsonb_build_object('nom', c.nom, 'adresse', c.adresse, 'email', c.email, 'telephone', c.telephone);
  else
    cl := '{}';
  end if;
  -- Les informations écrites sur le document complètent ou remplacent la fiche : SIREN, adresse de livraison, client professionnel.
  select cl || coalesce(jsonb_object_agg(key, left(trim(value), 300)), '{}') into cl
    from jsonb_each_text(case when jsonb_typeof(p_client_libre) = 'object' then p_client_libre else '{}' end)
    where key in ('nom', 'adresse', 'email', 'telephone', 'siren', 'tva_intra', 'livraison', 'pro') and trim(coalesce(value, '')) <> '';
  if length(trim(coalesce(cl->>'nom', ''))) < 2 then raise exception 'Indiquez le nom du client.'; end if;
  if cl ? 'siren' then cl := cl || jsonb_build_object('siren', regexp_replace(cl->>'siren', '\s', '', 'g')); end if;
  if cl ? 'siren' and cl->>'siren' !~ '^\d{9}$' then raise exception 'Le SIREN du client a 9 chiffres.'; end if;
  -- Les conditions : seulement les clés connues, vérifiées une par une.
  if jsonb_typeof(p_conditions) = 'object' then
    if coalesce(p_conditions->>'acompte', '') = 'oui' then
      if p_type <> 'facture' or not exists (select 1 from carbu.ventes where id = p_source and structure_id = p_structure and type = 'devis' and statut in ('emis', 'accepte')) then
        raise exception 'Une facture d''acompte se fait depuis un devis envoyé.';
      end if;
      k := k || '{"acompte": "oui"}';
    end if;
    -- Facture de situation : l'avancement total des travaux du devis, en %.
    if coalesce(p_conditions->>'situation', '') <> '' then
      if p_type <> 'facture' or not exists (select 1 from carbu.ventes where id = p_source and structure_id = p_structure and type = 'devis' and statut in ('emis', 'accepte')) then
        raise exception 'Une facture de situation se fait depuis un devis envoyé.';
      end if;
      begin x := (p_conditions->>'situation')::numeric; exception when others then raise exception 'L''avancement va de 1 à 100 %%.'; end;
      if x <= 0 or x > 100 then raise exception 'L''avancement va de 1 à 100 %%.'; end if;
      k := k || jsonb_build_object('situation', x);
    end if;
    if coalesce(p_conditions->>'retenue', '') <> '' then
      begin x := (p_conditions->>'retenue')::numeric; exception when others then raise exception 'La retenue de garantie va de 0 à 5 %%.'; end;
      if x <= 0 or x > 5 then raise exception 'La retenue de garantie va de 0 à 5 %%.'; end if;
      k := k || jsonb_build_object('retenue', x);
    end if;
    if coalesce(p_conditions->>'autoliquidation', '') = 'oui' then
      if coalesce(cl->>'pro', '') <> 'oui' then raise exception 'L''autoliquidation se fait seulement pour un client professionnel.'; end if;
      k := k || '{"autoliquidation": "oui"}';
    end if;
    if coalesce(p_conditions->>'tva_reduite', '') = 'oui' then k := k || '{"tva_reduite": "oui"}'; end if;
    if coalesce(p_conditions->>'debut', '') <> '' then
      begin k := k || jsonb_build_object('debut', (p_conditions->>'debut')::date); exception when others then raise exception 'La date de début n''est pas valable.'; end;
    end if;
    if trim(coalesce(p_conditions->>'duree', '')) <> '' then k := k || jsonb_build_object('duree', left(trim(p_conditions->>'duree'), 60)); end if;
  end if;
  select * into r from carbu.lignes_vente(p_lignes, coalesce(f->>'franchise', '') = 'oui' or k ? 'autoliquidation');
  if jsonb_array_length(r.lignes) = 0 then raise exception 'Ajoutez au moins une ligne.'; end if;
  if p_type <> 'avoir' and r.ht + r.tva < 0 then raise exception 'Le total ne peut pas être négatif. Pour rembourser, faites un avoir.'; end if;
  if p_type = 'avoir' and r.ht + r.tva > 0 then raise exception 'Un avoir a un montant négatif.'; end if;
  if p_type = 'avoir' and not exists (select 1 from carbu.ventes where id = p_source and structure_id = p_structure and type = 'facture' and statut = 'emis') then
    raise exception 'Un avoir corrige une facture émise.';
  end if;
  select coalesce(jsonb_object_agg(key, left(trim(value), 120)), '{}') into d from jsonb_each_text(case when jsonb_typeof(p_details) = 'object' then p_details else '{}' end)
    -- Les champs connus, et les champs libres que l'entreprise nomme elle-même (« N° de commande »…).
    where (key in ('plaque', 'vehicule', 'km', 'depart', 'arrivee', 'distance', 'heure', 'reference', 'chantier', 'commande')
      or (length(trim(key)) between 2 and 40 and key !~ '[[:cntrl:]]')) and trim(coalesce(value, '')) <> '';
  if (select count(*) from jsonb_object_keys(d)) > 12 then raise exception 'Pas plus de 12 champs sur un document.'; end if;
  if p_source is not null and not exists (select 1 from carbu.ventes where id = p_source and structure_id = p_structure) then raise exception 'Document introuvable.'; end if;
  if p_location is not null and not exists (select 1 from carbu.locations where id = p_location and structure_id = p_structure) then raise exception 'Contrat introuvable.'; end if;
  if p_id is null then
    if (select count(*) from carbu.ventes where structure_id = p_structure and statut = 'brouillon') >= 500 then raise exception 'Trop de brouillons. Supprimez-en.'; end if;
    insert into carbu.ventes (structure_id, type, client_id, client, categorie, lignes, total_ht, total_tva, total_ttc, date_prestation, echeance, valable_jusqu,
        details, objet, notes, source_id, location_id, cree_par, conditions)
      values (p_structure, p_type, c.id, cl, p_categorie, r.lignes, r.ht, r.tva, r.ht + r.tva, p_date_prestation, p_echeance, p_valable, d,
        left(trim(coalesce(p_objet, '')), 200), left(trim(coalesce(p_notes, '')), 1500), p_source, p_location, moi.id, k) returning id into v_id;
  else
    select * into v from carbu.ventes where id = p_id and structure_id = p_structure for update;
    if not found then raise exception 'Document introuvable.'; end if;
    if v.statut <> 'brouillon' then raise exception 'Ce document est émis : il ne peut plus changer. Pour une facture, faites un avoir.'; end if;
    update carbu.ventes set client_id = c.id, client = cl, categorie = p_categorie, lignes = r.lignes, total_ht = r.ht, total_tva = r.tva, total_ttc = r.ht + r.tva,
      date_prestation = p_date_prestation, echeance = p_echeance, valable_jusqu = p_valable, details = d, objet = left(trim(coalesce(p_objet, '')), 200),
      notes = left(trim(coalesce(p_notes, '')), 1500), conditions = k, maj = now() where id = p_id returning id into v_id;
  end if;
  if c.id is not null then update carbu.clients set vu_le = now() where id = c.id; end if;
  return v_id;
end $$;

-- Émettre : le numéro suivant, sans trou, et l'identité du vendeur recopiée. Ensuite plus rien ne change.
create or replace function public.pro_emettre(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v carbu.ventes; s carbu.structures; an int := extract(year from now() at time zone 'Europe/Paris'); n int; prefixe text;
begin
  select * into v from carbu.ventes where id = p_id for update;
  if not found then raise exception 'Document introuvable.'; end if;
  perform carbu.exiger(v.structure_id, 'comptabilite');
  if v.statut <> 'brouillon' then raise exception 'Ce document est déjà émis.'; end if;
  select * into s from carbu.structures where id = v.structure_id for update; -- un numéro chacun
  if v.type <> 'devis' and (coalesce(s.facturation->>'adresse', '') = '' or coalesce(s.facturation->>'siren', s.facturation->>'siret', '') = '') then
    raise exception 'Remplissez d''abord vos informations de facturation : adresse et SIREN.';
  end if;
  if v.type <> 'devis' and coalesce(v.client->>'adresse', '') = '' and coalesce(v.client->>'pro', '') = 'oui' then
    raise exception 'Indiquez l''adresse du client professionnel.';
  end if;
  select coalesce(max(rang), 0) + 1 into n from carbu.ventes where structure_id = v.structure_id and type = v.type and annee = an;
  prefixe := case v.type when 'devis' then 'D' when 'facture' then 'F' else 'A' end;
  update carbu.ventes set statut = 'emis', emis_le = now(), annee = an, rang = n, numero = prefixe || '-' || an || '-' || lpad(n::text, 4, '0'),
    date_prestation = coalesce(date_prestation, (now() at time zone 'Europe/Paris')::date),
    echeance = case when type = 'facture' then coalesce(echeance, (now() at time zone 'Europe/Paris')::date + coalesce(nullif(s.facturation->>'delai', '')::int, 30)) end,
    vendeur = jsonb_build_object('nom', s.nom) || s.facturation, maj = now()
    where id = v.id returning numero into prefixe;
  return prefixe;
end $$;

-- Seul un brouillon peut être supprimé : un numéro donné reste pour toujours.
create or replace function public.pro_supprimer_brouillon(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.ventes;
begin
  select * into v from carbu.ventes where id = p_id;
  perform carbu.exiger(v.structure_id, 'comptabilite');
  if v.statut <> 'brouillon' then raise exception 'Un document émis ne se supprime pas. Pour une facture, faites un avoir.'; end if;
  delete from carbu.ventes where id = v.id;
end $$;

-- Le client accepte (avec sa signature) ou refuse un devis émis.
create or replace function public.pro_devis_reponse(p_id uuid, p_accepte boolean, p_signature text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.ventes;
begin
  select * into v from carbu.ventes where id = p_id for update;
  perform carbu.exiger(v.structure_id, 'comptabilite');
  if v.type <> 'devis' or v.statut <> 'emis' then raise exception 'Seul un devis envoyé peut être accepté ou refusé.'; end if;
  update carbu.ventes set statut = case when p_accepte then 'accepte' else 'refuse' end, accepte_le = case when p_accepte then now() end,
    signature = case when p_accepte then carbu.signature(p_signature) end where id = v.id;
end $$;

-- Mes prix : une ligne gardée pour les prochains devis.
create or replace function public.pro_prix(p_structure uuid, p_id uuid, p_designation text, p_unite text, p_prix numeric, p_tva numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform carbu.exiger(p_structure, 'comptabilite');
  if length(trim(coalesce(p_designation, ''))) < 2 then raise exception 'Écrivez la désignation.'; end if;
  if p_prix is null or abs(p_prix) > 1000000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  if p_tva is null or p_tva not between 0 and 30 then raise exception 'Le taux de TVA n''est pas valable.'; end if;
  if p_id is null then
    if (select count(*) from carbu.prix where structure_id = p_structure) >= 500 then raise exception 'Vous avez déjà 500 prix. Supprimez-en.'; end if;
    insert into carbu.prix (structure_id, designation, unite, prix_ht, tva)
      values (p_structure, left(trim(p_designation), 300), left(trim(coalesce(p_unite, 'u')), 20), p_prix, p_tva) returning id into v_id;
  else
    update carbu.prix set designation = left(trim(p_designation), 300), unite = left(trim(coalesce(p_unite, 'u')), 20), prix_ht = p_prix, tva = p_tva
      where id = p_id and structure_id = p_structure returning id into v_id;
    if v_id is null then raise exception 'Prix introuvable.'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.pro_supprimer_prix(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.prix;
begin
  select * into v from carbu.prix where id = p_id;
  if not found then raise exception 'Prix introuvable.'; end if;
  perform carbu.exiger(v.structure_id, 'comptabilite');
  delete from carbu.prix where id = v.id;
end $$;

-- Signature à distance : le lien secret d'un devis envoyé, créé une seule fois.
create or replace function public.pro_lien_devis(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v carbu.ventes;
begin
  select * into v from carbu.ventes where id = p_id for update;
  perform carbu.exiger(v.structure_id, 'comptabilite');
  if v.type <> 'devis' or v.statut = 'brouillon' then raise exception 'Partagez d''abord le devis.'; end if;
  if v.lien is null then
    update carbu.ventes set lien = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') where id = v.id returning lien into v.lien;
  end if;
  return v.lien;
end $$;

-- Le client ouvre le lien, sans compte : il voit seulement ce devis.
create or replace function public.pro_devis_public(p_lien text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v carbu.ventes; n text;
begin
  if coalesce(length(p_lien), 0) <> 64 then raise exception 'Ce lien n''est pas valable.'; end if;
  select * into v from carbu.ventes where lien = p_lien and type = 'devis' and statut <> 'brouillon';
  if v.id is null then raise exception 'Ce lien n''est pas valable, ou le devis a été retiré.'; end if;
  select nom into n from carbu.structures where id = v.structure_id;
  return jsonb_build_object('id', v.id, 'type', v.type, 'numero', v.numero, 'statut', v.statut, 'emis', v.emis_le, 'date_prestation', v.date_prestation,
    'echeance', v.echeance, 'valable', v.valable_jusqu, 'client_id', null, 'client', v.client, 'categorie', v.categorie,
    -- Le prix d'achat reste à l'entreprise.
    'lignes', (select coalesce(jsonb_agg(x - 'achat'), '[]') from jsonb_array_elements(v.lignes) x),
    'ht', v.total_ht, 'tva', v.total_tva, 'ttc', v.total_ttc, 'details', v.details, 'objet', v.objet, 'notes', v.notes, 'vendeur', v.vendeur,
    'source', null, 'location', null, 'accepte', v.accepte_le, 'signe', v.signature is not null, 'cree', v.cree_le, 'conditions', v.conditions,
    'reponse_nom', v.reponse_nom, 'structure', n);
end $$;

-- Le client répond depuis le lien : il accepte (nom et signature) ou refuse. Une seule réponse.
create or replace function public.pro_devis_signer(p_lien text, p_accepte boolean, p_nom text, p_signature text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.ventes;
begin
  if coalesce(length(p_lien), 0) <> 64 then raise exception 'Ce lien n''est pas valable.'; end if;
  select * into v from carbu.ventes where lien = p_lien and type = 'devis' for update;
  if v.id is null or v.statut = 'brouillon' then raise exception 'Ce lien n''est pas valable, ou le devis a été retiré.'; end if;
  if v.statut <> 'emis' then raise exception 'Ce devis a déjà reçu une réponse.'; end if;
  if p_accepte and v.valable_jusqu < current_date then raise exception 'Ce devis n''est plus valable. Demandez un nouveau devis.'; end if;
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Écrivez votre nom.'; end if;
  if p_accepte and coalesce(p_signature, '') = '' then raise exception 'Signez dans le cadre.'; end if;
  update carbu.ventes set statut = case when p_accepte then 'accepte' else 'refuse' end, accepte_le = case when p_accepte then now() end,
    signature = case when p_accepte then carbu.signature(p_signature) end, reponse_nom = left(trim(p_nom), 120), maj = now() where id = v.id;
end $$;

-- Fiche du chantier : adresse, client, note.
-- Accès du chantier : digicode, stationnement, étage, animal, quand le client est là. Visible par l'équipe seulement,
-- jamais par le lien du sous-traitant. Pas de code d'alarme ici : trop risqué si un téléphone est perdu.
alter table carbu.projets add column if not exists acces jsonb not null default '{}';

create or replace function public.pro_acces_chantier(p_id uuid, p_acces jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare p carbu.projets; moi carbu.membres; a jsonb;
begin
  select * into p from carbu.projets where id = p_id;
  if not found then raise exception 'Ce chantier ou ce client n''existe plus.'; end if;
  moi := carbu.moi(p.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  select coalesce(jsonb_object_agg(key, left(trim(value), 200)), '{}') into a
    from jsonb_each_text(case when jsonb_typeof(p_acces) = 'object' then p_acces else '{}' end)
    where key in ('entree', 'cles', 'stationnement', 'etage', 'animal', 'dispo', 'consignes') and trim(coalesce(value, '')) <> '';
  update carbu.projets set acces = a where id = p.id;
end $$;

-- Registre des clés confiées par les clients : qui les a, depuis quand, et quand elles ont été rendues.
-- Phrases toutes prêtes de l'entreprise : partagées avec toute l'équipe (notes de devis, bons, messages).
create table if not exists carbu.phrases (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  membre_id uuid references carbu.membres on delete set null,
  texte text not null check (length(texte) between 2 and 300),
  cree_le timestamptz not null default now(),
  unique (structure_id, texte)
);
alter table carbu.phrases enable row level security;

create or replace function public.pro_phrase(p_structure uuid, p_texte text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid; v text := left(trim(coalesce(p_texte, '')), 300);
begin
  if length(v) < 2 then raise exception 'Écrivez la phrase.'; end if;
  if (select count(*) from carbu.phrases where structure_id = p_structure) >= 200 then raise exception 'Trop de phrases. Retirez celles qui ne servent plus.'; end if;
  insert into carbu.phrases (structure_id, membre_id, texte) values (p_structure, moi.id, v)
    on conflict (structure_id, texte) do update set texte = excluded.texte returning id into v_id;
  return v_id;
end $$;

-- Retirer une phrase : la personne qui l'a ajoutée, ou un responsable de l'équipe.
create or replace function public.pro_phrase_retirer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f carbu.phrases; moi carbu.membres;
begin
  select * into f from carbu.phrases where id = p_id;
  if not found then return; end if;
  moi := carbu.moi(f.structure_id);
  if f.membre_id is distinct from moi.id and not carbu.peut(moi, 'equipe') then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  delete from carbu.phrases where id = p_id;
end $$;

create table if not exists carbu.cles (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  projet_id uuid references carbu.projets on delete set null,
  libelle text not null,
  membre_id uuid references carbu.membres on delete set null, -- qui les a ; vide : rangées au bureau
  depuis timestamptz not null default now(),
  rendue_le timestamptz,
  historique jsonb not null default '[]',
  cree_le timestamptz not null default now()
);
create index if not exists cles_structure on carbu.cles (structure_id, rendue_le);
alter table carbu.cles enable row level security;

create or replace function public.pro_cle(p_structure uuid, p_projet uuid, p_libelle text, p_membre uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid;
begin
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if length(trim(coalesce(p_libelle, ''))) < 2 then raise exception 'Décrivez les clés : par exemple « 2 clés porte d''entrée et badge ».'; end if;
  perform carbu.verifier_projet(p_structure, p_projet);
  if p_membre is not null and not exists (select 1 from carbu.membres where id = p_membre and structure_id = p_structure and actif) then raise exception 'Choisissez la personne.'; end if;
  if (select count(*) from carbu.cles where structure_id = p_structure and rendue_le is null) >= 500 then raise exception 'Trop de clés en cours. Notez celles qui ont été rendues.'; end if;
  insert into carbu.cles (structure_id, projet_id, libelle, membre_id, historique)
    values (p_structure, p_projet, left(trim(p_libelle), 160), p_membre, jsonb_build_array(jsonb_build_object('quand', now(), 'par', moi.nom, 'vers', coalesce((select nom from carbu.membres where id = p_membre), ''))))
    returning id into v_id;
  return v_id;
end $$;

-- Donner les clés à quelqu'un (vide : au bureau), ou les rendre au client. Le chef, ou la personne qui les a.
create or replace function public.pro_cle_bouger(p_id uuid, p_membre uuid, p_rendue boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare c carbu.cles; moi carbu.membres;
begin
  select * into c from carbu.cles where id = p_id for update;
  if not found then raise exception 'Ces clés ne sont plus dans le registre.'; end if;
  moi := carbu.moi(c.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or c.membre_id = moi.id) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if c.rendue_le is not null then raise exception 'Ces clés ont déjà été rendues.'; end if;
  if p_membre is not null and not exists (select 1 from carbu.membres where id = p_membre and structure_id = c.structure_id and actif) then raise exception 'Choisissez la personne.'; end if;
  update carbu.cles set membre_id = case when p_rendue then null else p_membre end, depuis = now(), rendue_le = case when p_rendue then now() end,
    historique = (historique || jsonb_build_array(jsonb_build_object('quand', now(), 'par', moi.nom, 'vers',
      case when p_rendue then 'client' else coalesce((select nom from carbu.membres where id = p_membre), '') end)))
    where id = c.id;
end $$;

create or replace function public.pro_fiche_chantier(p_id uuid, p_adresse text, p_client uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare p carbu.projets; moi carbu.membres;
begin
  select * into p from carbu.projets where id = p_id;
  if not found then raise exception 'Ce chantier ou ce client n''existe plus.'; end if;
  moi := carbu.moi(p.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  if p_client is not null and not exists (select 1 from carbu.clients where id = p_client and structure_id = p.structure_id) then
    raise exception 'Client introuvable.';
  end if;
  update carbu.projets set adresse = left(trim(coalesce(p_adresse, '')), 300), client_id = p_client, note = left(trim(coalesce(p_note, '')), 2000) where id = p.id;
end $$;

-- Ajouter ou modifier une ligne de liste. Tout le monde peut ajouter une tâche, un matériau ou une course ;
-- le contenu des véhicules, le stock et les outils sont tenus par les responsables.
create or replace function public.pro_element(p_structure uuid, p_id uuid, p_sorte text, p_projet uuid, p_vehicule uuid, p_libelle text,
  p_quantite numeric default null, p_unite text default '', p_prix numeric default null, p_seuil numeric default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); chef boolean; v_id uuid; e carbu.elements;
begin
  chef := carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite');
  if p_sorte not in ('tache', 'materiau', 'course', 'bord', 'stock', 'outil') then raise exception 'Cette liste n''existe pas.'; end if;
  if p_sorte in ('bord', 'stock', 'outil') and not chef then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if length(trim(coalesce(p_libelle, ''))) < 1 then raise exception 'Écrivez ce qu''il faut.'; end if;
  if coalesce(abs(p_quantite), 0) > 1000000 or coalesce(abs(p_prix), 0) > 1000000 or coalesce(abs(p_seuil), 0) > 1000000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  perform carbu.verifier_projet(p_structure, p_projet);
  if p_sorte in ('tache', 'materiau') and p_projet is null then raise exception 'Choisissez le chantier.'; end if;
  if p_sorte = 'bord' and (p_vehicule is null or not exists (select 1 from carbu.vehicules where id = p_vehicule and structure_id = p_structure)) then
    raise exception 'Véhicule introuvable.';
  end if;
  if p_id is null then
    if (select count(*) from carbu.elements where structure_id = p_structure) >= 5000 then raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.'; end if;
    insert into carbu.elements (structure_id, sorte, projet_id, vehicule_id, libelle, quantite, unite, prix_ht, seuil, cree_par)
      values (p_structure, p_sorte, case when p_sorte in ('bord', 'stock', 'outil') then null else p_projet end, case when p_sorte = 'bord' then p_vehicule end,
        left(trim(p_libelle), 200), p_quantite, left(trim(coalesce(p_unite, '')), 20), case when chef then p_prix end, p_seuil, moi.id)
      returning id into v_id;
  else
    select * into e from carbu.elements where id = p_id and structure_id = p_structure;
    if not found then raise exception 'Cette ligne n''existe plus.'; end if;
    if not chef and e.cree_par is distinct from moi.id then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
    update carbu.elements set libelle = left(trim(p_libelle), 200), quantite = p_quantite, unite = left(trim(coalesce(p_unite, '')), 20),
      prix_ht = case when chef then p_prix else prix_ht end, seuil = p_seuil where id = e.id returning id into v_id;
  end if;
  return v_id;
end $$;

-- Cocher : tâche faite, course achetée, matériau posé. Stock : nouvelle quantité. Outil : prêté à quelqu'un, ou rendu.
create or replace function public.pro_element_etat(p_id uuid, p_etat text, p_quantite numeric default null, p_membre uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e carbu.elements; moi carbu.membres;
begin
  select * into e from carbu.elements where id = p_id;
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  moi := carbu.moi(e.structure_id);
  if p_etat not in ('a_faire', 'fait', 'achete', 'pose') then raise exception 'Cette action n''est pas possible.'; end if;
  if e.sorte = 'stock' then
    if p_quantite is null or p_quantite < 0 or p_quantite > 1000000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
    update carbu.elements set quantite = p_quantite, fait_par = moi.id, fait_le = now() where id = e.id;
  elsif e.sorte = 'outil' then
    if p_membre is not null and not exists (select 1 from carbu.membres where id = p_membre and structure_id = e.structure_id and actif) then
      raise exception 'Personne introuvable dans l''équipe.';
    end if;
    update carbu.elements set membre_id = p_membre, depuis = case when p_membre is null then null else now() end, fait_par = moi.id, fait_le = now() where id = e.id;
  else
    update carbu.elements set etat = p_etat, fait_par = case when p_etat = 'a_faire' then null else moi.id end, fait_nom = '',
      fait_le = case when p_etat = 'a_faire' then null else now() end where id = e.id;
  end if;
end $$;

create or replace function public.pro_supprimer_element(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e carbu.elements; moi carbu.membres;
begin
  select * into e from carbu.elements where id = p_id;
  if not found then return; end if;
  moi := carbu.moi(e.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite')) and e.cree_par is distinct from moi.id then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  delete from carbu.elements where id = e.id;
end $$;

-- Contenu du véhicule vérifié à la prise ou au retour : ce qui manque est signalé à l'entretien.
create or replace function public.pro_manque_bord(p_vehicule uuid, p_manque text[], p_retour boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  moi := carbu.moi(v_structure);
  if coalesce(array_length(p_manque, 1), 0) = 0 then return; end if;
  insert into carbu.messages (structure_id, type, de_membre, vehicule_id, texte, categorie)
    values (v_structure, 'probleme', moi.id, p_vehicule,
      left(case when p_retour then 'Manque à bord au retour : ' else 'Manque à bord au départ : ' end || array_to_string(p_manque[1:50], ', '), 1000), 'controle');
end $$;

-- Début ou fin de journée : un seul bouton. Une journée oubliée se ferme toute seule après 16 heures.
-- p_quand : l'heure du clic, quand le pointage a attendu le retour du réseau (12 heures au plus).
drop function if exists public.pro_pointer(uuid, int);
drop function if exists public.pro_pointer(uuid, int, timestamptz);
create or replace function public.pro_pointer(p_structure uuid, p_pause int default 0, p_quand timestamptz default null, p_projet uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); o carbu.pointages;
  q timestamptz := case when p_quand between now() - interval '12 hours' and now() + interval '5 minutes' then least(p_quand, now()) else now() end;
  v_projet uuid;
begin
  select id into v_projet from carbu.projets where id = p_projet and structure_id = p_structure and actif;
  select * into o from carbu.pointages where membre_id = moi.id and fin is null order by debut desc limit 1 for update;
  if found and o.debut > q - interval '16 hours' and q > o.debut then
    update carbu.pointages set fin = q, pause_min = greatest(0, least(coalesce(p_pause, 0), 600)) where id = o.id;
    return 'fin';
  end if;
  if found then update carbu.pointages set fin = least(o.debut + interval '16 hours', greatest(q, o.debut)) where id = o.id; end if;
  insert into carbu.pointages (structure_id, membre_id, debut, projet_id) values (p_structure, moi.id, q, v_projet);
  return 'debut';
end $$;

-- En cours de journée : passer sur un autre chantier. La partie déjà faite reste comptée sur l'ancien.
create or replace function public.pro_changer_chantier(p_structure uuid, p_projet uuid, p_quand timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); o carbu.pointages; v_projet uuid;
  q timestamptz := case when p_quand between now() - interval '12 hours' and now() + interval '5 minutes' then least(p_quand, now()) else now() end;
begin
  if p_projet is not null then
    select id into v_projet from carbu.projets where id = p_projet and structure_id = p_structure and actif;
    if not found then raise exception 'Ce chantier n''existe plus.'; end if;
  end if;
  select * into o from carbu.pointages where membre_id = moi.id and fin is null and debut > q - interval '16 hours' order by debut desc limit 1 for update;
  if not found then raise exception 'Commencez d''abord votre journée.'; end if;
  if o.projet_id is not distinct from v_projet then return; end if;
  -- Changé dans les 2 premières minutes : on corrige simplement le chantier.
  if q < o.debut + interval '2 minutes' then
    update carbu.pointages set projet_id = v_projet where id = o.id;
    return;
  end if;
  update carbu.pointages set fin = q where id = o.id;
  insert into carbu.pointages (structure_id, membre_id, debut, projet_id) values (p_structure, moi.id, q, v_projet);
end $$;

-- Le responsable corrige une journée (heure oubliée, pause). Le salarié voit que c'est corrigé.
create or replace function public.pro_corriger_pointage(p_id uuid, p_membre uuid, p_debut timestamptz, p_fin timestamptz, p_pause int) returns void
language plpgsql security definer set search_path = '' as $$
declare o carbu.pointages; moi carbu.membres; v_structure uuid;
begin
  if p_id is null then
    select structure_id into v_structure from carbu.membres where id = p_membre;
  else
    select * into o from carbu.pointages where id = p_id;
    if not found then raise exception 'Cette journée n''existe plus.'; end if;
    v_structure := o.structure_id;
  end if;
  moi := carbu.exiger(v_structure, 'equipe');
  if p_debut is null or (p_fin is not null and p_fin <= p_debut) or p_fin - p_debut > interval '24 hours' then raise exception 'Les heures ne sont pas valables.'; end if;
  if p_id is null then
    insert into carbu.pointages (structure_id, membre_id, debut, fin, pause_min, corrige_par)
      values (v_structure, p_membre, p_debut, p_fin, greatest(0, least(coalesce(p_pause, 0), 600)), moi.id);
  else
    update carbu.pointages set debut = p_debut, fin = p_fin, pause_min = greatest(0, least(coalesce(p_pause, 0), 600)), corrige_par = moi.id where id = o.id;
  end if;
end $$;

-- Bon d'intervention ou PV de réception, avec le nom et la signature du client.
create or replace function public.pro_rapport(p_structure uuid, p_projet uuid, p_sorte text, p_contenu jsonb, p_nom text, p_signature text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid;
begin
  if p_sorte not in ('bon', 'pv') then raise exception 'Cette action n''est pas possible.'; end if;
  perform carbu.verifier_projet(p_structure, p_projet);
  if jsonb_typeof(p_contenu) <> 'object' or length(p_contenu::text) >= 20000 then raise exception 'Le document est trop long.'; end if;
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Écrivez le nom du client.'; end if;
  if (select count(*) from carbu.rapports where structure_id = p_structure and cree_le > now() - interval '1 day') >= 200 then
    raise exception 'Trop de documents aujourd''hui. Réessayez demain.';
  end if;
  insert into carbu.rapports (structure_id, projet_id, sorte, contenu, signature, signe_nom, cree_par)
    values (p_structure, p_projet, p_sorte, p_contenu, carbu.signature(p_signature), left(trim(p_nom), 120), moi.id) returning id into v_id;
  return v_id;
end $$;

create or replace function public.pro_rapport_signature(p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare r carbu.rapports;
begin
  select * into r from carbu.rapports where id = p_id;
  if not found then raise exception 'Ce document n''existe plus.'; end if;
  perform carbu.moi(r.structure_id);
  return case when r.signature is not null then 'data:image/jpeg;base64,' || replace(encode(r.signature, 'base64'), E'\n', '') end;
end $$;

create or replace function public.pro_supprimer_rapport(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r carbu.rapports; moi carbu.membres;
begin
  select * into r from carbu.rapports where id = p_id;
  if not found then return; end if;
  moi := carbu.moi(r.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe')) and (r.cree_par is distinct from moi.id or r.cree_le < now() - interval '1 day') then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  delete from carbu.rapports where id = r.id;
end $$;

-- Une photo du chantier, déjà réduite sur le téléphone. 80 photos au plus par chantier.
create or replace function public.pro_photo_chantier(p_projet uuid, p_moment text, p_legende text, p_photo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p carbu.projets; moi carbu.membres; d record; v_id uuid;
begin
  select * into p from carbu.projets where id = p_projet;
  if not found then raise exception 'Ce chantier ou ce client n''existe plus.'; end if;
  moi := carbu.moi(p.structure_id);
  if p_moment not in ('avant', 'pendant', 'apres') then raise exception 'Cette action n''est pas possible.'; end if;
  if (select count(*) from carbu.photos_chantier where projet_id = p.id) >= 80 then raise exception 'Ce chantier a déjà 80 photos. Supprimez-en.'; end if;
  select * into d from carbu.decoder(p_photo, false);
  insert into carbu.photos_chantier (structure_id, projet_id, membre_id, moment, legende, donnees)
    values (p.structure_id, p.id, moi.id, p_moment, left(trim(coalesce(p_legende, '')), 200), d.donnees) returning id into v_id;
  return v_id;
end $$;

create or replace function public.pro_voir_photo_chantier(p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare x carbu.photos_chantier;
begin
  select * into x from carbu.photos_chantier where id = p_id;
  if not found then raise exception 'Cette photo n''existe plus.'; end if;
  perform carbu.moi(x.structure_id);
  if x.emplacement <> 'base' then raise exception 'Ce fichier n''est pas disponible pour le moment.'; end if;
  return 'data:image/jpeg;base64,' || replace(encode(x.donnees, 'base64'), E'\n', '');
end $$;

create or replace function public.pro_supprimer_photo_chantier(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x carbu.photos_chantier; moi carbu.membres;
begin
  select * into x from carbu.photos_chantier where id = p_id;
  if not found then return; end if;
  moi := carbu.moi(x.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe')) and x.membre_id is distinct from moi.id then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  delete from carbu.photos_chantier where id = x.id;
end $$;

-- Garder les lignes d'un devis comme modèle, sous un nom. Le même nom remplace l'ancien modèle.
create or replace function public.pro_modele(p_structure uuid, p_nom text, p_lignes jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform carbu.exiger(p_structure, 'comptabilite');
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Donnez un nom au modèle.'; end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) = 0 or jsonb_array_length(p_lignes) > 300 or length(p_lignes::text) > 150000 then
    raise exception 'Le modèle doit avoir entre 1 et 300 lignes.';
  end if;
  select id into v_id from carbu.modeles where structure_id = p_structure and lower(nom) = lower(trim(p_nom));
  if v_id is null then
    if (select count(*) from carbu.modeles where structure_id = p_structure) >= 100 then raise exception 'Vous avez déjà 100 modèles. Supprimez-en.'; end if;
    insert into carbu.modeles (structure_id, nom, lignes) values (p_structure, left(trim(p_nom), 120), p_lignes) returning id into v_id;
  else
    update carbu.modeles set lignes = p_lignes where id = v_id;
  end if;
  return v_id;
end $$;

create or replace function public.pro_supprimer_modele(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m carbu.modeles;
begin
  select * into m from carbu.modeles where id = p_id;
  if not found then return; end if;
  perform carbu.exiger(m.structure_id, 'comptabilite');
  delete from carbu.modeles where id = m.id;
end $$;

-- Le responsable crée ou coupe le lien d'un sous-traitant pour un chantier.
create or replace function public.pro_lien_chantier(p_id uuid, p_nom text, p_couper boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare p carbu.projets; moi carbu.membres;
begin
  select * into p from carbu.projets where id = p_id for update;
  if not found then raise exception 'Ce chantier ou ce client n''existe plus.'; end if;
  moi := carbu.moi(p.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_couper then
    update carbu.projets set lien = null, lien_nom = '' where id = p.id;
    return null;
  end if;
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Écrivez le nom du sous-traitant.'; end if;
  update carbu.projets set lien = coalesce(lien, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
    lien_nom = left(trim(p_nom), 120) where id = p.id returning lien into p.lien;
  return p.lien;
end $$;

-- Le sous-traitant ouvre le lien, sans compte : ce chantier seulement, sans prix ni client.
create or replace function public.pro_chantier_public(p_lien text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p carbu.projets;
begin
  if coalesce(length(p_lien), 0) <> 64 then raise exception 'Ce lien n''est pas valable.'; end if;
  select * into p from carbu.projets where lien = p_lien and actif;
  if not found then raise exception 'Ce lien n''est plus valable. Demandez-en un nouveau à l''entreprise.'; end if;
  return jsonb_build_object('nom', p.nom, 'adresse', p.adresse, 'note', p.note, 'pour', p.lien_nom,
    'entreprise', (select nom from carbu.structures where id = p.structure_id),
    'taches', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'libelle', e.libelle, 'etat', e.etat, 'fait_le', e.fait_le,
        'fait_par', coalesce(m.nom, nullif(e.fait_nom, ''))) order by e.cree_le), '[]')
      from carbu.elements e left join carbu.membres m on m.id = e.fait_par where e.projet_id = p.id and e.sorte = 'tache'),
    'materiaux', (select coalesce(jsonb_agg(jsonb_build_object('libelle', e.libelle, 'quantite', e.quantite, 'unite', e.unite, 'etat', e.etat) order by e.cree_le), '[]')
      from carbu.elements e where e.projet_id = p.id and e.sorte = 'materiau'));
end $$;

-- Le sous-traitant coche une tâche de ce chantier. Son nom est gardé avec la tâche.
create or replace function public.pro_chantier_tache(p_lien text, p_id uuid, p_fait boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p carbu.projets;
begin
  if coalesce(length(p_lien), 0) <> 64 then raise exception 'Ce lien n''est pas valable.'; end if;
  select * into p from carbu.projets where lien = p_lien and actif;
  if not found then raise exception 'Ce lien n''est plus valable. Demandez-en un nouveau à l''entreprise.'; end if;
  update carbu.elements set etat = case when p_fait then 'fait' else 'a_faire' end, fait_par = null,
    fait_nom = case when p_fait then left(p.lien_nom || ' (sous-traitant)', 160) else '' end, fait_le = case when p_fait then now() end
    where id = p_id and projet_id = p.id and sorte = 'tache';
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
end $$;

-- Afficher ou cacher une partie de l'application pour toute l'entreprise. Les données restent.
create or replace function public.pro_modules(p_structure uuid, p_modules jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform carbu.exiger(p_structure, 'equipe');
  select coalesce(jsonb_object_agg(key, value), '{}') into v from jsonb_each(case when jsonb_typeof(p_modules) = 'object' then p_modules else '{}' end)
    where key in ('chantiers', 'heures', 'stock', 'devis', 'atelier', 'missions', 'tournees', 'securite') and jsonb_typeof(value) = 'boolean';
  update carbu.structures set modules = v where id = p_structure;
end $$;

-- Le salarié demande des congés : les dates seulement, jamais la raison.
create or replace function public.pro_demander_conge(p_structure uuid, p_du date, p_au date) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if p_du is null or p_au is null or p_au < p_du then raise exception 'La fin doit être après le début.'; end if;
  if p_du < current_date - 1 or p_au > current_date + 400 then raise exception 'Les dates ne sont pas valables.'; end if;
  if (select count(*) from carbu.absences where membre_id = moi.id and statut = 'demandee') >= 10 then
    raise exception 'Vous avez déjà 10 demandes en attente.';
  end if;
  insert into carbu.absences (structure_id, membre_id, du, au, statut) values (p_structure, moi.id, p_du, p_au, 'demandee');
end $$;

-- Le responsable accepte ou refuse une demande de congés.
create or replace function public.pro_repondre_conge(p_id uuid, p_accepte boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a carbu.absences;
begin
  select * into a from carbu.absences where id = p_id for update;
  if not found then raise exception 'Cette demande n''existe plus.'; end if;
  perform carbu.exiger(a.structure_id, 'trajets');
  if a.statut <> 'demandee' then raise exception 'Cette demande a déjà une réponse.'; end if;
  update carbu.absences set statut = case when p_accepte then 'acceptee' else 'refusee' end where id = a.id;
end $$;

create or replace function public.pro_vente_signature(p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v carbu.ventes;
begin
  select * into v from carbu.ventes where id = p_id;
  perform carbu.exiger(v.structure_id, 'comptabilite');
  return case when v.signature is not null then 'data:image/jpeg;base64,' || replace(encode(v.signature, 'base64'), E'\n', '') end;
end $$;

/* ------------------------------ Droits d'appel ------------------------------ */

-- Paquet 23 : logistique, stock et entrepôts.
-- Lieux de stock : entrepôt, agence ou secteur, ou un véhicule (le stock de la camionnette).
create table if not exists carbu.lieux_stock (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 120),
  type text not null default 'entrepot' check (type in ('entrepot', 'agence', 'vehicule')),
  vehicule_id uuid references carbu.vehicules on delete cascade,
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);
create index if not exists lieux_stock_structure on carbu.lieux_stock (structure_id);
create unique index if not exists lieux_stock_vehicule on carbu.lieux_stock (vehicule_id) where vehicule_id is not null;
alter table carbu.lieux_stock enable row level security;

-- Fiche article : référence, code-barres ou QR, fournisseur attitré, seuils.
create table if not exists carbu.articles (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 160),
  reference text not null default '' check (length(reference) <= 60),
  code text not null default '' check (length(code) <= 80),
  unite text not null default '' check (length(unite) <= 20),
  prix_achat numeric(12, 2) check (prix_achat is null or prix_achat between 0 and 1000000),
  fournisseur_id uuid references carbu.fournisseurs on delete set null,
  ref_fournisseur text not null default '' check (length(ref_fournisseur) <= 60),
  delai_jours int check (delai_jours is null or delai_jours between 0 and 365),
  seuil_commande numeric(12, 2) check (seuil_commande is null or seuil_commande between 0 and 1000000),
  seuil_rupture numeric(12, 2) check (seuil_rupture is null or seuil_rupture between 0 and 1000000),
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);
create index if not exists articles_structure on carbu.articles (structure_id);
alter table carbu.articles enable row level security;

-- La quantité d'un article dans un lieu, et son emplacement exact (Allée B, Rayon 3, Bac 12).
create table if not exists carbu.stocks (
  article_id uuid not null references carbu.articles on delete cascade,
  lieu_id uuid not null references carbu.lieux_stock on delete cascade,
  quantite numeric(12, 2) not null default 0 check (quantite between 0 and 1000000),
  emplacement text not null default '' check (length(emplacement) <= 80),
  primary key (article_id, lieu_id)
);
alter table carbu.stocks enable row level security;

-- Historique des entrées et sorties : qui, quand, combien.
create table if not exists carbu.mouvements (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  article_id uuid not null references carbu.articles on delete cascade,
  lieu_id uuid not null references carbu.lieux_stock on delete cascade,
  vers_lieu uuid references carbu.lieux_stock on delete set null,
  projet_id uuid references carbu.projets on delete set null,
  motif text not null check (motif in ('entree', 'sortie', 'inventaire', 'transfert', 'livraison', 'preparation')),
  delta numeric(12, 2) not null,
  apres numeric(12, 2) not null,
  membre_id uuid references carbu.membres on delete set null,
  note text not null default '' check (length(note) <= 200),
  le timestamptz not null default now()
);
create index if not exists mouvements_structure on carbu.mouvements (structure_id, le desc);
alter table carbu.mouvements enable row level security;

-- Commandes aux fournisseurs, puis répartition de la livraison.
create table if not exists carbu.commandes (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  fournisseur_id uuid references carbu.fournisseurs on delete set null,
  statut text not null default 'a_envoyer' check (statut in ('a_envoyer', 'envoyee', 'recue', 'annulee')),
  lignes jsonb not null default '[]' check (jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) <= 200),
  suivi text not null default '' check (length(suivi) <= 120),
  cree_par uuid references carbu.membres on delete set null,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists commandes_structure on carbu.commandes (structure_id, cree_le desc);
alter table carbu.commandes enable row level security;

-- Préparation de commande et expédition : liste avec emplacements, articles cochés, colis validé, puis expédié et livré.
create table if not exists carbu.preparations (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 160),
  projet_id uuid references carbu.projets on delete set null,
  lieu_id uuid not null references carbu.lieux_stock on delete cascade,
  vers_lieu uuid references carbu.lieux_stock on delete set null,
  statut text not null default 'en_preparation' check (statut in ('en_preparation', 'prete', 'expediee', 'livree')),
  lignes jsonb not null default '[]' check (jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) <= 200),
  suivi text not null default '' check (length(suivi) <= 120),
  sortie_faite boolean not null default false,
  cree_par uuid references carbu.membres on delete set null,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists preparations_structure on carbu.preparations (structure_id, cree_le desc);
alter table carbu.preparations enable row level security;

-- Les responsables (trajets, équipe, entretien ou comptabilité) tiennent les fiches, les lieux et les commandes.
create or replace function carbu.chef_stock(moi carbu.membres) returns boolean
language sql stable security definer set search_path = '' as $$
  select carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite');
$$;

-- Change une quantité et garde la trace. Ne descend jamais sous zéro.
create or replace function carbu.stock_ajuster(p_structure uuid, p_article uuid, p_lieu uuid, p_delta numeric, p_motif text, p_membre uuid,
  p_vers uuid default null, p_projet uuid default null, p_note text default '') returns numeric
language plpgsql security definer set search_path = '' as $$
declare avant numeric; apres numeric;
begin
  if not exists (select 1 from carbu.articles where id = p_article and structure_id = p_structure) then raise exception 'Article introuvable.'; end if;
  if not exists (select 1 from carbu.lieux_stock where id = p_lieu and structure_id = p_structure) then raise exception 'Lieu de stock introuvable.'; end if;
  insert into carbu.stocks (article_id, lieu_id, quantite) values (p_article, p_lieu, 0) on conflict do nothing;
  select quantite into avant from carbu.stocks where article_id = p_article and lieu_id = p_lieu for update;
  apres := avant + p_delta;
  if apres < 0 then raise exception 'Pas assez en stock à cet endroit.'; end if;
  if apres > 1000000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  update carbu.stocks set quantite = apres where article_id = p_article and lieu_id = p_lieu;
  if p_delta <> 0 or p_motif = 'inventaire' then
    insert into carbu.mouvements (structure_id, article_id, lieu_id, vers_lieu, projet_id, motif, delta, apres, membre_id, note)
      values (p_structure, p_article, p_lieu, p_vers, p_projet, p_motif, p_delta, apres, p_membre, left(coalesce(p_note, ''), 200));
  end if;
  return apres;
end $$;

create or replace function public.pro_lieu_stock(p_structure uuid, p_id uuid, p_nom text, p_type text default 'entrepot', p_vehicule uuid default null, p_actif boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid;
begin
  if not carbu.chef_stock(moi) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if coalesce(p_type, '') not in ('entrepot', 'agence', 'vehicule') then raise exception 'Cette action n''est pas possible.'; end if;
  if p_type = 'vehicule' and (p_vehicule is null or not exists (select 1 from carbu.vehicules where id = p_vehicule and structure_id = p_structure)) then raise exception 'Véhicule introuvable.'; end if;
  if length(trim(coalesce(p_nom, ''))) < 1 then raise exception 'Donnez un nom à ce lieu.'; end if;
  if p_id is null then
    if (select count(*) from carbu.lieux_stock where structure_id = p_structure) >= 200 then raise exception 'Trop de lieux de stock.'; end if;
    if p_type = 'vehicule' then
      select id into v_id from carbu.lieux_stock where vehicule_id = p_vehicule;
      if found then update carbu.lieux_stock set actif = true, nom = left(trim(p_nom), 120) where id = v_id; return v_id; end if;
    end if;
    insert into carbu.lieux_stock (structure_id, nom, type, vehicule_id) values (p_structure, left(trim(p_nom), 120), p_type, case when p_type = 'vehicule' then p_vehicule end) returning id into v_id;
  else
    update carbu.lieux_stock set nom = left(trim(p_nom), 120), actif = coalesce(p_actif, true) where id = p_id and structure_id = p_structure returning id into v_id;
    if v_id is null then raise exception 'Lieu de stock introuvable.'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.pro_article(p_structure uuid, p_id uuid, p_nom text, p_reference text default '', p_code text default '', p_unite text default '',
  p_achat numeric default null, p_fournisseur uuid default null, p_ref_fournisseur text default '', p_delai int default null,
  p_seuil_commande numeric default null, p_seuil_rupture numeric default null, p_actif boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid; c text := left(trim(coalesce(p_code, '')), 80);
begin
  if not carbu.chef_stock(moi) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if length(trim(coalesce(p_nom, ''))) < 1 then raise exception 'Donnez un nom à l''article.'; end if;
  if p_fournisseur is not null and not exists (select 1 from carbu.fournisseurs where id = p_fournisseur and structure_id = p_structure) then raise exception 'Fournisseur introuvable.'; end if;
  if coalesce(p_achat, 0) not between 0 and 1000000 or coalesce(p_seuil_commande, 0) not between 0 and 1000000 or coalesce(p_seuil_rupture, 0) not between 0 and 1000000
    or coalesce(p_delai, 0) not between 0 and 365 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  if c <> '' and exists (select 1 from carbu.articles where structure_id = p_structure and code = c and id is distinct from p_id) then raise exception 'Ce code est déjà sur un autre article.'; end if;
  if p_id is null then
    if (select count(*) from carbu.articles where structure_id = p_structure) >= 5000 then raise exception 'Trop d''articles.'; end if;
    insert into carbu.articles (structure_id, nom, reference, code, unite, prix_achat, fournisseur_id, ref_fournisseur, delai_jours, seuil_commande, seuil_rupture)
      values (p_structure, left(trim(p_nom), 160), left(trim(coalesce(p_reference, '')), 60), c, left(trim(coalesce(p_unite, '')), 20), p_achat, p_fournisseur,
        left(trim(coalesce(p_ref_fournisseur, '')), 60), p_delai, p_seuil_commande, p_seuil_rupture) returning id into v_id;
  else
    update carbu.articles set nom = left(trim(p_nom), 160), reference = left(trim(coalesce(p_reference, '')), 60), code = c, unite = left(trim(coalesce(p_unite, '')), 20),
      prix_achat = p_achat, fournisseur_id = p_fournisseur, ref_fournisseur = left(trim(coalesce(p_ref_fournisseur, '')), 60), delai_jours = p_delai,
      seuil_commande = p_seuil_commande, seuil_rupture = p_seuil_rupture, actif = coalesce(p_actif, true)
      where id = p_id and structure_id = p_structure returning id into v_id;
    if v_id is null then raise exception 'Article introuvable.'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.pro_stock_emplacement(p_article uuid, p_lieu uuid, p_emplacement text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; moi carbu.membres;
begin
  select structure_id into s from carbu.articles where id = p_article;
  moi := carbu.moi(s);
  if not carbu.chef_stock(moi) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if not exists (select 1 from carbu.lieux_stock where id = p_lieu and structure_id = s) then raise exception 'Lieu de stock introuvable.'; end if;
  insert into carbu.stocks (article_id, lieu_id, emplacement) values (p_article, p_lieu, left(trim(coalesce(p_emplacement, '')), 80))
    on conflict (article_id, lieu_id) do update set emplacement = excluded.emplacement;
end $$;

-- Entrée ou sortie : toute l'équipe peut prendre ou ranger une pièce (la trace dit qui).
create or replace function public.pro_stock_bouger(p_article uuid, p_lieu uuid, p_quantite numeric, p_sortie boolean, p_projet uuid default null, p_note text default '') returns numeric
language plpgsql security definer set search_path = '' as $$
declare s uuid; moi carbu.membres;
begin
  select structure_id into s from carbu.articles where id = p_article;
  moi := carbu.moi(s);
  if p_quantite is null or p_quantite <= 0 or p_quantite > 1000000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  perform carbu.verifier_projet(s, p_projet);
  return carbu.stock_ajuster(s, p_article, p_lieu, case when p_sortie then -p_quantite else p_quantite end, case when p_sortie then 'sortie' else 'entree' end, moi.id, null, p_projet, p_note);
end $$;

-- Transfert d'un lieu à un autre (du dépôt vers la camionnette d'un technicien, par exemple).
create or replace function public.pro_stock_transfert(p_article uuid, p_de uuid, p_vers uuid, p_quantite numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; moi carbu.membres;
begin
  select structure_id into s from carbu.articles where id = p_article;
  moi := carbu.moi(s);
  if p_de = p_vers then raise exception 'Choisissez deux lieux différents.'; end if;
  if p_quantite is null or p_quantite <= 0 or p_quantite > 1000000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  perform carbu.stock_ajuster(s, p_article, p_de, -p_quantite, 'transfert', moi.id, p_vers);
  perform carbu.stock_ajuster(s, p_article, p_vers, p_quantite, 'transfert', moi.id, p_de);
end $$;

-- Inventaire d'un lieu : on donne ce qu'on a compté, l'écart est enregistré.
create or replace function public.pro_stock_inventaire(p_lieu uuid, p_comptes jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare s uuid; moi carbu.membres; x jsonb; n numeric; avant numeric; ecarts int := 0;
begin
  select structure_id into s from carbu.lieux_stock where id = p_lieu;
  moi := carbu.moi(s);
  if jsonb_typeof(p_comptes) <> 'array' or jsonb_array_length(p_comptes) > 1000 then raise exception 'Cette action n''est pas possible.'; end if;
  for x in select * from jsonb_array_elements(p_comptes) loop
    n := (x->>'quantite')::numeric;
    if n is null or n < 0 or n > 1000000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
    select coalesce((select quantite from carbu.stocks where article_id = (x->>'article')::uuid and lieu_id = p_lieu), 0) into avant;
    perform carbu.stock_ajuster(s, (x->>'article')::uuid, p_lieu, n - avant, 'inventaire', moi.id, null, null, 'Inventaire');
    if n <> avant then ecarts := ecarts + 1; end if;
  end loop;
  return ecarts;
end $$;

-- Commande à un fournisseur : lignes [{article, quantite}].
create or replace function public.pro_commande(p_structure uuid, p_fournisseur uuid, p_lignes jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid; propres jsonb;
begin
  if not carbu.chef_stock(moi) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_fournisseur is not null and not exists (select 1 from carbu.fournisseurs where id = p_fournisseur and structure_id = p_structure) then raise exception 'Fournisseur introuvable.'; end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) = 0 or jsonb_array_length(p_lignes) > 200 then raise exception 'Ajoutez au moins un article.'; end if;
  select jsonb_agg(jsonb_build_object('article', a.id, 'quantite', (x->>'quantite')::numeric)) into propres
    from jsonb_array_elements(p_lignes) x join carbu.articles a on a.id = (x->>'article')::uuid and a.structure_id = p_structure
    where (x->>'quantite')::numeric > 0 and (x->>'quantite')::numeric <= 1000000;
  if propres is null then raise exception 'Ajoutez au moins un article.'; end if;
  if (select count(*) from carbu.commandes where structure_id = p_structure and cree_le > now() - interval '1 day') >= 100 then raise exception 'Trop de commandes aujourd''hui.'; end if;
  insert into carbu.commandes (structure_id, fournisseur_id, lignes, cree_par) values (p_structure, p_fournisseur, propres, moi.id) returning id into v_id;
  return v_id;
end $$;

create or replace function public.pro_commande_etat(p_id uuid, p_statut text, p_suivi text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c carbu.commandes; moi carbu.membres;
begin
  select * into c from carbu.commandes where id = p_id;
  if not found then raise exception 'Cette commande n''existe plus.'; end if;
  moi := carbu.moi(c.structure_id);
  if not carbu.chef_stock(moi) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_statut not in ('a_envoyer', 'envoyee', 'annulee') or c.statut = 'recue' then raise exception 'Cette action n''est pas possible.'; end if;
  update carbu.commandes set statut = p_statut, suivi = left(trim(coalesce(p_suivi, suivi)), 120), maj_le = now() where id = c.id;
end $$;

-- Livraison reçue : chaque quantité va dans un lieu de stock, ou part directement sur un chantier.
-- p_repartition : [{article, quantite, lieu}] ou [{article, quantite, lieu, projet}] (alors entrée puis sortie pour ce chantier).
create or replace function public.pro_commande_recevoir(p_id uuid, p_repartition jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare c carbu.commandes; moi carbu.membres; x jsonb; n numeric; v_projet uuid;
begin
  select * into c from carbu.commandes where id = p_id for update;
  if not found then raise exception 'Cette commande n''existe plus.'; end if;
  moi := carbu.moi(c.structure_id);
  if not carbu.chef_stock(moi) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if c.statut in ('recue', 'annulee') then raise exception 'Cette action n''est pas possible.'; end if;
  if jsonb_typeof(p_repartition) <> 'array' or jsonb_array_length(p_repartition) > 600 then raise exception 'Cette action n''est pas possible.'; end if;
  for x in select * from jsonb_array_elements(p_repartition) loop
    n := (x->>'quantite')::numeric;
    if n is null or n <= 0 then continue; end if;
    v_projet := nullif(x->>'projet', '')::uuid;
    perform carbu.verifier_projet(c.structure_id, v_projet);
    perform carbu.stock_ajuster(c.structure_id, (x->>'article')::uuid, (x->>'lieu')::uuid, n, 'livraison', moi.id, null, null, 'Commande reçue');
    if v_projet is not null then
      perform carbu.stock_ajuster(c.structure_id, (x->>'article')::uuid, (x->>'lieu')::uuid, -n, 'sortie', moi.id, null, v_projet, 'Livré sur le chantier');
    end if;
  end loop;
  update carbu.commandes set statut = 'recue', maj_le = now() where id = c.id;
end $$;

-- Préparation : lignes [{article, quantite, fait}] prises dans un lieu, pour un chantier ou un autre lieu.
create or replace function public.pro_preparation(p_structure uuid, p_id uuid, p_nom text, p_lieu uuid, p_lignes jsonb, p_projet uuid default null, p_vers uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid; propres jsonb; pr carbu.preparations;
begin
  if not carbu.chef_stock(moi) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if not exists (select 1 from carbu.lieux_stock where id = p_lieu and structure_id = p_structure) then raise exception 'Lieu de stock introuvable.'; end if;
  if p_vers is not null and not exists (select 1 from carbu.lieux_stock where id = p_vers and structure_id = p_structure) then raise exception 'Lieu de stock introuvable.'; end if;
  perform carbu.verifier_projet(p_structure, p_projet);
  if length(trim(coalesce(p_nom, ''))) < 1 then raise exception 'Donnez un nom à la préparation.'; end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 200 then raise exception 'Cette action n''est pas possible.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('article', a.id, 'quantite', (x->>'quantite')::numeric, 'fait', coalesce((x->>'fait')::boolean, false))), '[]') into propres
    from jsonb_array_elements(p_lignes) x join carbu.articles a on a.id = (x->>'article')::uuid and a.structure_id = p_structure
    where (x->>'quantite')::numeric > 0 and (x->>'quantite')::numeric <= 1000000;
  if jsonb_array_length(propres) = 0 then raise exception 'Ajoutez au moins un article.'; end if;
  if p_id is null then
    if (select count(*) from carbu.preparations where structure_id = p_structure and cree_le > now() - interval '1 day') >= 200 then raise exception 'Trop de préparations aujourd''hui.'; end if;
    insert into carbu.preparations (structure_id, nom, projet_id, lieu_id, vers_lieu, lignes, cree_par)
      values (p_structure, left(trim(p_nom), 160), p_projet, p_lieu, p_vers, propres, moi.id) returning id into v_id;
  else
    select * into pr from carbu.preparations where id = p_id and structure_id = p_structure;
    if not found then raise exception 'Cette préparation n''existe plus.'; end if;
    if pr.sortie_faite then raise exception 'Le colis est déjà validé : il ne se modifie plus.'; end if;
    update carbu.preparations set nom = left(trim(p_nom), 160), projet_id = p_projet, lieu_id = p_lieu, vers_lieu = p_vers, lignes = propres, maj_le = now() where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

-- Cocher un article pendant la préparation : toute l'équipe.
create or replace function public.pro_preparation_cocher(p_id uuid, p_article uuid, p_fait boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare pr carbu.preparations; moi carbu.membres;
begin
  select * into pr from carbu.preparations where id = p_id for update;
  if not found then raise exception 'Cette préparation n''existe plus.'; end if;
  moi := carbu.moi(pr.structure_id);
  if pr.sortie_faite then raise exception 'Le colis est déjà validé : il ne se modifie plus.'; end if;
  update carbu.preparations set lignes = (select jsonb_agg(case when x->>'article' = p_article::text then x || jsonb_build_object('fait', coalesce(p_fait, false)) else x end) from jsonb_array_elements(lignes) x),
    maj_le = now() where id = pr.id;
end $$;

-- Colis validé (le stock sort du lieu, ou part vers l'autre lieu), puis Expédié (n° de suivi) et Livré.
create or replace function public.pro_preparation_etat(p_id uuid, p_statut text, p_suivi text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare pr carbu.preparations; moi carbu.membres; x jsonb;
begin
  select * into pr from carbu.preparations where id = p_id for update;
  if not found then raise exception 'Cette préparation n''existe plus.'; end if;
  moi := carbu.moi(pr.structure_id);
  if p_statut not in ('prete', 'expediee', 'livree') then raise exception 'Cette action n''est pas possible.'; end if;
  if not pr.sortie_faite then
    if exists (select 1 from jsonb_array_elements(pr.lignes) l where not coalesce((l->>'fait')::boolean, false)) then raise exception 'Cochez d''abord tous les articles du colis.'; end if;
    for x in select * from jsonb_array_elements(pr.lignes) loop
      if pr.vers_lieu is not null then
        perform carbu.stock_ajuster(pr.structure_id, (x->>'article')::uuid, pr.lieu_id, -((x->>'quantite')::numeric), 'transfert', moi.id, pr.vers_lieu, pr.projet_id, left(pr.nom, 200));
      else
        perform carbu.stock_ajuster(pr.structure_id, (x->>'article')::uuid, pr.lieu_id, -((x->>'quantite')::numeric), 'preparation', moi.id, null, pr.projet_id, left(pr.nom, 200));
      end if;
    end loop;
  end if;
  -- Un colis vers un autre lieu entre dans ce lieu à la livraison.
  if p_statut = 'livree' and pr.vers_lieu is not null and pr.statut <> 'livree' then
    for x in select * from jsonb_array_elements(pr.lignes) loop
      perform carbu.stock_ajuster(pr.structure_id, (x->>'article')::uuid, pr.vers_lieu, (x->>'quantite')::numeric, 'transfert', moi.id, pr.lieu_id, pr.projet_id, left(pr.nom, 200));
    end loop;
  end if;
  update carbu.preparations set statut = p_statut, sortie_faite = true, suivi = left(trim(coalesce(p_suivi, suivi)), 120), maj_le = now() where id = pr.id;
end $$;

create or replace function public.pro_supprimer_stock(p_type text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; moi carbu.membres;
begin
  if p_type = 'article' then select structure_id into s from carbu.articles where id = p_id;
  elsif p_type = 'lieu' then select structure_id into s from carbu.lieux_stock where id = p_id;
  elsif p_type = 'commande' then select structure_id into s from carbu.commandes where id = p_id;
  elsif p_type = 'preparation' then select structure_id into s from carbu.preparations where id = p_id;
  else raise exception 'Cette action n''est pas possible.'; end if;
  if s is null then return; end if;
  moi := carbu.moi(s);
  if not carbu.chef_stock(moi) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  -- Un article ou un lieu qui a de l'historique est seulement retiré de la liste (l'historique reste).
  if p_type = 'article' then
    if exists (select 1 from carbu.mouvements where article_id = p_id) then update carbu.articles set actif = false where id = p_id; else delete from carbu.articles where id = p_id; end if;
  elsif p_type = 'lieu' then
    if exists (select 1 from carbu.stocks where lieu_id = p_id and quantite > 0) then raise exception 'Ce lieu contient encore du stock. Transférez-le d''abord.'; end if;
    if exists (select 1 from carbu.mouvements where lieu_id = p_id) then update carbu.lieux_stock set actif = false where id = p_id; else delete from carbu.lieux_stock where id = p_id; end if;
  elsif p_type = 'commande' then delete from carbu.commandes where id = p_id and statut <> 'recue';
  else delete from carbu.preparations where id = p_id and not sortie_faite; end if;
end $$;

-- L'ancien « stock du dépôt » passe dans le nouveau stock, une seule fois, sans rien effacer.
do $$ declare s record; v_lieu uuid; e record; v_art uuid; begin
  for s in select distinct structure_id from carbu.elements where sorte = 'stock'
    and not exists (select 1 from carbu.lieux_stock l where l.structure_id = elements.structure_id) loop
    insert into carbu.lieux_stock (structure_id, nom, type) values (s.structure_id, 'Dépôt principal', 'entrepot') returning id into v_lieu;
    for e in select * from carbu.elements where structure_id = s.structure_id and sorte = 'stock' loop
      insert into carbu.articles (structure_id, nom, unite, prix_achat, seuil_commande) values (s.structure_id, left(e.libelle, 160), e.unite, e.prix_ht, e.seuil) returning id into v_art;
      insert into carbu.stocks (article_id, lieu_id, quantite) values (v_art, v_lieu, greatest(0, coalesce(e.quantite, 0)));
    end loop;
  end loop;
end $$;

-- Paquet 20 : espace client. Un lien secret par client : tous ses devis et factures, la signature, les PDF,
-- le paiement par le lien de l'entreprise (sans frais FULLX), et ses questions avec photo.
alter table carbu.clients add column if not exists lien text unique check (lien is null or length(lien) = 64);

create table if not exists carbu.demandes_client (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  client_id uuid not null references carbu.clients on delete cascade,
  vente_id uuid references carbu.ventes on delete set null,
  texte text not null check (length(trim(texte)) between 2 and 1000),
  photo bytea check (photo is null or length(photo) <= 400000),
  reponse text not null default '' check (length(reponse) <= 1000),
  repondu_par uuid references carbu.membres on delete set null,
  repondu_le timestamptz,
  traitee boolean not null default false,
  cree_le timestamptz not null default now()
);
create index if not exists demandes_client_structure on carbu.demandes_client (structure_id, cree_le desc);
alter table carbu.demandes_client enable row level security;

-- Le lien de l'espace client, créé une seule fois (ou remplacé : l'ancien ne marche plus).
create or replace function public.pro_lien_client(p_id uuid, p_nouveau boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare c carbu.clients;
begin
  select * into c from carbu.clients where id = p_id for update;
  if not found then raise exception 'Client introuvable.'; end if;
  perform carbu.exiger(c.structure_id, 'comptabilite');
  if c.lien is null or p_nouveau then
    update carbu.clients set lien = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') where id = c.id returning lien into c.lien;
  end if;
  return c.lien;
end $$;

-- Ce que le client voit, sans compte : ses documents envoyés (jamais les brouillons), et ses questions.
create or replace function public.pro_espace_client(p_lien text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c carbu.clients; s carbu.structures; v record;
begin
  if coalesce(length(p_lien), 0) <> 64 then raise exception 'Ce lien n''est pas valable.'; end if;
  select * into c from carbu.clients where lien = p_lien;
  if not found then raise exception 'Ce lien n''est pas valable, ou il a été remplacé.'; end if;
  select * into s from carbu.structures where id = c.structure_id;
  -- Chaque devis envoyé a son lien de signature.
  for v in select id from carbu.ventes where client_id = c.id and type = 'devis' and statut = 'emis' and lien is null loop
    update carbu.ventes set lien = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') where id = v.id;
  end loop;
  return jsonb_build_object(
    'structure', coalesce(nullif(s.facturation->>'raison', ''), s.nom),
    'telephone', coalesce(nullif(s.facturation->>'telephone', ''), s.telephone),
    'email', coalesce(nullif(s.facturation->>'email', ''), s.email),
    'paiement', s.facturation->>'paiement',
    'client', c.nom,
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'type', x.type, 'numero', x.numero, 'statut', x.statut, 'emis', x.emis_le,
        'echeance', x.echeance, 'valable', x.valable_jusqu, 'ttc', x.total_ttc, 'objet', x.objet, 'lien', case when x.type = 'devis' and x.statut = 'emis' then x.lien end)
        order by x.emis_le desc nulls last), '[]')
      from carbu.ventes x where x.client_id = c.id and x.statut <> 'brouillon'),
    'demandes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'texte', d.texte, 'photo', d.photo is not null, 'reponse', nullif(d.reponse, ''),
        'repondu_le', d.repondu_le, 'cree_le', d.cree_le, 'vente', d.vente_id) order by d.cree_le desc), '[]')
      from carbu.demandes_client d where d.client_id = c.id and d.cree_le > now() - interval '1 year'));
end $$;

-- Un document du client, pour le lire et l'enregistrer en PDF. Le prix d'achat reste à l'entreprise.
create or replace function public.pro_espace_document(p_lien text, p_vente uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c carbu.clients; v carbu.ventes; n text;
begin
  if coalesce(length(p_lien), 0) <> 64 then raise exception 'Ce lien n''est pas valable.'; end if;
  select * into c from carbu.clients where lien = p_lien;
  if not found then raise exception 'Ce lien n''est pas valable, ou il a été remplacé.'; end if;
  select * into v from carbu.ventes where id = p_vente and client_id = c.id and statut <> 'brouillon';
  if v.id is null then raise exception 'Ce document n''est plus disponible.'; end if;
  select nom into n from carbu.structures where id = v.structure_id;
  return jsonb_build_object('id', v.id, 'type', v.type, 'numero', v.numero, 'statut', v.statut, 'emis', v.emis_le, 'date_prestation', v.date_prestation,
    'echeance', v.echeance, 'valable', v.valable_jusqu, 'client_id', null, 'client', v.client, 'categorie', v.categorie,
    'lignes', (select coalesce(jsonb_agg(x - 'achat'), '[]') from jsonb_array_elements(v.lignes) x),
    'ht', v.total_ht, 'tva', v.total_tva, 'ttc', v.total_ttc, 'details', v.details, 'objet', v.objet, 'notes', v.notes, 'vendeur', v.vendeur,
    'source', null, 'location', null, 'accepte', v.accepte_le, 'signe', v.signature is not null, 'cree', v.cree_le, 'conditions', v.conditions,
    'reponse_nom', v.reponse_nom, 'structure', n);
end $$;

-- Le client pose une question ou signale un problème, avec une photo s'il veut. 10 par jour au plus.
create or replace function public.pro_espace_demande(p_lien text, p_texte text, p_photo text default null, p_vente uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c carbu.clients; img bytea;
begin
  if coalesce(length(p_lien), 0) <> 64 then raise exception 'Ce lien n''est pas valable.'; end if;
  select * into c from carbu.clients where lien = p_lien;
  if not found then raise exception 'Ce lien n''est pas valable, ou il a été remplacé.'; end if;
  if length(trim(coalesce(p_texte, ''))) < 2 then raise exception 'Écrivez votre question.'; end if;
  if (select count(*) from carbu.demandes_client where client_id = c.id and cree_le > now() - interval '1 day') >= 10 then
    raise exception 'Vous avez déjà envoyé beaucoup de messages aujourd''hui. Appelez l''entreprise si c''est urgent.';
  end if;
  if p_vente is not null and not exists (select 1 from carbu.ventes where id = p_vente and client_id = c.id) then raise exception 'Ce document n''est plus disponible.'; end if;
  if coalesce(p_photo, '') <> '' then
    select donnees into img from carbu.decoder(p_photo, false);
    perform carbu.verifier_place(c.structure_id, length(img));
  end if;
  insert into carbu.demandes_client (structure_id, client_id, vente_id, texte, photo) values (c.structure_id, c.id, p_vente, left(trim(p_texte), 1000), img);
end $$;

-- L'entreprise répond (le client voit la réponse dans son espace) ou marque la demande comme traitée.
create or replace function public.pro_repondre_demande(p_id uuid, p_reponse text default null, p_traitee boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare d carbu.demandes_client; moi carbu.membres;
begin
  select * into d from carbu.demandes_client where id = p_id;
  if not found then raise exception 'Cette demande n''existe plus.'; end if;
  moi := carbu.moi(d.structure_id);
  if not (carbu.peut(moi, 'comptabilite') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  update carbu.demandes_client set
    reponse = case when p_reponse is null then reponse else left(trim(p_reponse), 1000) end,
    repondu_par = case when coalesce(trim(p_reponse), '') <> '' then moi.id else repondu_par end,
    repondu_le = case when coalesce(trim(p_reponse), '') <> '' then now() else repondu_le end,
    traitee = coalesce(p_traitee, true) where id = d.id;
end $$;

-- La photo d'une demande, pour l'équipe.
create or replace function public.pro_photo_demande(p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare d carbu.demandes_client; moi carbu.membres;
begin
  select * into d from carbu.demandes_client where id = p_id;
  if not found or d.photo is null then return null; end if;
  moi := carbu.moi(d.structure_id);
  if not (carbu.peut(moi, 'comptabilite') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  return 'data:image/jpeg;base64,' || replace(encode(d.photo, 'base64'), E'\n', '');
end $$;

-- Paquet 13 : véhicules. Date du dernier relevé de kilométrage, vidange tous les X km, pneus, relevé chaque semaine.
alter table carbu.vehicules add column if not exists km_le timestamptz;
alter table carbu.entretiens add column if not exists tous_les_km int check (tous_les_km between 500 and 200000);
alter table carbu.structures add column if not exists releve_km boolean not null default false;

-- Chaque changement de kilométrage note sa date : on sait quand le relevé a été fait.
create or replace function carbu.km_note() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.km is distinct from old.km then new.km_le := now(); end if;
  return new;
end $$;
create or replace trigger vehicules_km_le before update of km on carbu.vehicules for each row execute function carbu.km_note();

-- Relevé du kilométrage : la personne qui a le véhicule, ou un responsable.
create or replace function public.pro_releve_km(p_vehicule uuid, p_km int) returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.vehicules; moi carbu.membres;
begin
  select * into v from carbu.vehicules where id = p_vehicule and actif for update;
  if not found then raise exception 'Véhicule introuvable.'; end if;
  moi := carbu.moi(v.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien')
    or exists (select 1 from carbu.attributions a where a.vehicule_id = v.id and a.membre_id = moi.id and a.fin is null)) then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  perform carbu.verifier_km(v, p_km);
  update carbu.vehicules set km = p_km, km_le = now() where id = v.id;
end $$;

-- Demander le kilométrage chaque semaine aux conducteurs.
create or replace function public.pro_releve_hebdo(p_structure uuid, p_actif boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform carbu.exiger(p_structure, 'trajets');
  update carbu.structures set releve_km = coalesce(p_actif, false) where id = p_structure;
end $$;

-- Un entretien qui revient tous les X km (vidange tous les 20 000 km, par exemple).
create or replace function public.pro_entretien_km(p_entretien uuid, p_tous_km int) returns void
language plpgsql security definer set search_path = '' as $$
declare e carbu.entretiens;
begin
  select * into e from carbu.entretiens where id = p_entretien;
  if not found then raise exception 'Cet entretien n''existe plus.'; end if;
  perform carbu.exiger(e.structure_id, 'entretien');
  if p_tous_km is not null and p_tous_km not between 500 and 200000 then raise exception 'Indiquez un nombre de kilomètres entre 500 et 200 000.'; end if;
  update carbu.entretiens set tous_les_km = p_tous_km where id = e.id;
end $$;

-- Changement de pneus : la saison du véhicule change, et le changement est gardé dans son carnet.
create or replace function public.pro_pneus(p_vehicule uuid, p_saison text, p_km int default null, p_cout numeric default null, p_fournisseur uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.vehicules;
begin
  select * into v from carbu.vehicules where id = p_vehicule and actif for update;
  if not found then raise exception 'Véhicule introuvable.'; end if;
  perform carbu.exiger(v.structure_id, 'entretien');
  if p_saison not in ('ete', 'hiver', 'quatre_saisons') then raise exception 'Choisissez les pneus.'; end if;
  if p_cout is not null and p_cout not between 0 and 100000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  if p_fournisseur is not null and not exists (select 1 from carbu.fournisseurs where id = p_fournisseur and structure_id = v.structure_id) then raise exception 'Fournisseur introuvable.'; end if;
  if p_km is not null then perform carbu.verifier_km(v, p_km); end if;
  update carbu.vehicules set pneus = p_saison, km = coalesce(p_km, km) where id = v.id;
  insert into carbu.entretiens (structure_id, vehicule_id, libelle, km, le, type, cout, fournisseur_id, fait_le)
    values (v.structure_id, v.id, case p_saison when 'ete' then 'Pneus été posés' when 'hiver' then 'Pneus hiver posés' else 'Pneus 4 saisons posés' end,
      coalesce(p_km, v.km), current_date, 'entretien', p_cout, p_fournisseur, now());
end $$;

-- Coût de chaque véhicule mois par mois, sur 12 mois : carburant, frais, entretien et loyer.
create or replace function public.pro_cout_mois(p_structure uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('vehicule', v.id, 'mois', to_char(m, 'YYYY-MM'),
      'carburant', (select coalesce(sum(montant), 0) from carbu.tickets where vehicule_id = v.id and annule_le is null and quand >= m and quand < m + interval '1 month'),
      'frais', (select coalesce(sum(montant), 0) from carbu.frais where vehicule_id = v.id and type <> 'garage' and annule_le is null and quand >= m and quand < m + interval '1 month'),
      'entretien', (select coalesce(sum(cout), 0) from carbu.entretiens where vehicule_id = v.id and fait_le >= m and fait_le < m + interval '1 month')
        + (select coalesce(sum(montant), 0) from carbu.frais where vehicule_id = v.id and type = 'garage' and annule_le is null and quand >= m and quand < m + interval '1 month'),
      'loyer', case when v.contrat ? 'loyer' and (v.contrat->>'debut') is not null and (v.contrat->>'debut')::date < m + interval '1 month'
        and ((v.contrat->>'fin') is null or (v.contrat->>'fin')::date >= m) then coalesce(nullif(v.contrat->>'loyer', '')::numeric, 0) else 0 end)
      order by v.plaque, m), '[]')
    from carbu.vehicules v, generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
    where v.structure_id = p_structure and v.actif);
end $$;

-- Paquet 14 : carburant moins cher. Plafond mensuel par conducteur, et le prix le moins cher autour au moment du plein.
alter table carbu.membres add column if not exists plafond numeric(10, 2) check (plafond is null or plafond between 1 and 100000);
alter table carbu.tickets add column if not exists prix_min numeric(8, 3) check (prix_min is null or prix_min between 0.01 and 50);

-- Le responsable fixe un plafond de carburant et de frais par mois pour une personne (vide : pas de plafond).
create or replace function public.pro_plafond(p_membre uuid, p_plafond numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare m carbu.membres; moi carbu.membres;
begin
  select * into m from carbu.membres where id = p_membre;
  if not found then raise exception 'Personne introuvable dans l''équipe.'; end if;
  moi := carbu.moi(m.structure_id);
  if not (carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_plafond is not null and p_plafond not between 1 and 100000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  update carbu.membres set plafond = p_plafond where id = m.id;
end $$;

-- Juste après un plein : le prix le plus bas trouvé autour (5 km), pour voir l'économie possible. Seulement son propre ticket, dans les 2 heures.
create or replace function public.pro_ticket_prix_min(p_structure uuid, p_prix numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid;
begin
  if p_prix is null or p_prix not between 0.01 and 50 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  select id into v_id from carbu.tickets where structure_id = p_structure and membre_id = moi.id and annule_le is null and quand > now() - interval '2 hours'
    order by quand desc limit 1;
  if v_id is not null then update carbu.tickets set prix_min = round(p_prix, 3) where id = v_id; end if;
end $$;

-- Paquet 15 : matériel. Chantier où se trouve l'outil, contrôle annuel, outil cassé ou manquant, et l'historique de chaque outil.
alter table carbu.elements add column if not exists chez_projet uuid references carbu.projets on delete set null;
alter table carbu.elements add column if not exists controle text not null default '' check (controle in ('', 'echelle', 'extincteur', 'epi', 'electrique', 'autre'));
alter table carbu.elements add column if not exists controle_le date;
alter table carbu.elements add column if not exists etat_outil text not null default 'ok' check (etat_outil in ('ok', 'casse', 'manquant'));

create table if not exists carbu.outil_histo (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  element_id uuid not null references carbu.elements on delete cascade,
  quand timestamptz not null default now(),
  quoi text not null check (quoi in ('ajoute', 'confie', 'rendu', 'chantier', 'casse', 'manquant', 'ok', 'controle')),
  detail text not null default '',
  par text not null default ''
);
create index if not exists outil_histo_element on carbu.outil_histo (structure_id, element_id, quand desc);
alter table carbu.outil_histo enable row level security;

-- Chaque changement d'un outil (qui l'a, sur quel chantier, son état) est noté dans son historique.
create or replace function carbu.outil_trace() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_par text := coalesce((select nom from carbu.membres where structure_id = new.structure_id and user_id = auth.uid() limit 1), '');
begin
  if new.sorte <> 'outil' then return new; end if;
  if tg_op = 'INSERT' then
    insert into carbu.outil_histo (structure_id, element_id, quoi, par) values (new.structure_id, new.id, 'ajoute', v_par);
    return new;
  end if;
  if new.membre_id is distinct from old.membre_id then
    insert into carbu.outil_histo (structure_id, element_id, quoi, detail, par) values (new.structure_id, new.id,
      case when new.membre_id is null then 'rendu' else 'confie' end, coalesce((select nom from carbu.membres where id = coalesce(new.membre_id, old.membre_id)), ''), v_par);
  end if;
  if new.chez_projet is distinct from old.chez_projet then
    insert into carbu.outil_histo (structure_id, element_id, quoi, detail, par) values (new.structure_id, new.id, 'chantier',
      coalesce((select nom from carbu.projets where id = new.chez_projet), ''), v_par);
  end if;
  if new.etat_outil is distinct from old.etat_outil then
    insert into carbu.outil_histo (structure_id, element_id, quoi, par) values (new.structure_id, new.id, new.etat_outil, v_par);
  end if;
  return new;
end $$;
create or replace trigger outil_trace after insert or update on carbu.elements for each row execute function carbu.outil_trace();

-- Le responsable ajoute ou modifie un outil : nom, valeur, contrôle obligatoire et sa prochaine date.
create or replace function public.pro_outil(p_structure uuid, p_id uuid, p_libelle text, p_valeur numeric, p_controle text, p_controle_le date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid;
begin
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite')) then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  if length(trim(coalesce(p_libelle, ''))) < 1 then raise exception 'Écrivez ce qu''il faut.'; end if;
  if p_valeur is not null and p_valeur not between 0 and 1000000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  if coalesce(p_controle, '') not in ('', 'echelle', 'extincteur', 'epi', 'electrique', 'autre') then raise exception 'Cette action n''est pas possible.'; end if;
  if p_controle_le is not null and p_controle_le not between current_date - 3650 and current_date + 3650 then raise exception 'Cette date n''est pas valable.'; end if;
  if p_id is null then
    if (select count(*) from carbu.elements where structure_id = p_structure) >= 5000 then raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.'; end if;
    insert into carbu.elements (structure_id, sorte, libelle, prix_ht, controle, controle_le, cree_par)
      values (p_structure, 'outil', left(trim(p_libelle), 200), p_valeur, coalesce(p_controle, ''), p_controle_le, moi.id) returning id into v_id;
  else
    update carbu.elements set libelle = left(trim(p_libelle), 200), prix_ht = p_valeur, controle = coalesce(p_controle, ''), controle_le = p_controle_le
      where id = p_id and structure_id = p_structure and sorte = 'outil' returning id into v_id;
    if v_id is null then raise exception 'Cette ligne n''existe plus.'; end if;
  end if;
  return v_id;
end $$;

-- L'outil part sur un chantier (ou revient au dépôt). Le responsable, ou la personne qui l'a.
create or replace function public.pro_outil_chantier(p_id uuid, p_projet uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e carbu.elements; moi carbu.membres;
begin
  select * into e from carbu.elements where id = p_id and sorte = 'outil';
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  moi := carbu.moi(e.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite') or e.membre_id = moi.id) then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  perform carbu.verifier_projet(e.structure_id, p_projet);
  update carbu.elements set chez_projet = p_projet, fait_par = moi.id, fait_le = now() where id = e.id;
end $$;

-- Contrôle annuel fait (échelle, extincteur, EPI…) : le prochain est dans un an.
create or replace function public.pro_outil_controle(p_id uuid) returns date
language plpgsql security definer set search_path = '' as $$
declare e carbu.elements; moi carbu.membres; v_le date;
begin
  select * into e from carbu.elements where id = p_id and sorte = 'outil';
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  moi := carbu.moi(e.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite')) then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  v_le := (current_date + interval '1 year')::date;
  update carbu.elements set controle_le = v_le where id = e.id;
  insert into carbu.outil_histo (structure_id, element_id, quoi, detail, par) values (e.structure_id, e.id, 'controle', to_char(v_le, 'YYYY-MM-DD'), moi.nom);
  return v_le;
end $$;

-- Toute l'équipe peut signaler un outil cassé ou manquant, avec une photo : le responsable est prévenu.
-- Le remettre « en bon état » revient au responsable.
create or replace function public.pro_outil_signaler(p_id uuid, p_etat text, p_texte text default '', p_photo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e carbu.elements; moi carbu.membres;
begin
  select * into e from carbu.elements where id = p_id and sorte = 'outil';
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  moi := carbu.moi(e.structure_id);
  if p_etat not in ('ok', 'casse', 'manquant') then raise exception 'Cette action n''est pas possible.'; end if;
  if p_etat = 'ok' and not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite')) then
    raise exception 'Vous n''avez pas le droit de faire cette action.';
  end if;
  update carbu.elements set etat_outil = p_etat, fait_par = moi.id, fait_le = now() where id = e.id;
  if p_etat <> 'ok' then
    perform public.pro_message(e.structure_id, 'probleme', null, null,
      left(case when p_etat = 'casse' then '🔧✖ ' else '🔧? ' end || e.libelle || coalesce(nullif(' — ' || trim(coalesce(p_texte, '')), ' — '), ''), 1000),
      'outil', false, p_photo, 'photo.jpg');
  end if;
end $$;

-- Paquet 16 : équipe. Annuaire avec le téléphone, solde de congés, heures par semaine prévues au contrat.
alter table carbu.membres add column if not exists telephone text not null default '' check (length(telephone) <= 30);
alter table carbu.membres add column if not exists conges_an numeric(4, 1) check (conges_an is null or conges_an between 0 and 60);
alter table carbu.structures add column if not exists heures_semaine numeric(4, 1) not null default 35 check (heures_semaine between 1 and 60);

-- Chacun peut donner son numéro ; le responsable de l'équipe aussi, pour tout le monde.
create or replace function public.pro_telephone_membre(p_membre uuid, p_tel text) returns void
language plpgsql security definer set search_path = '' as $$
declare m carbu.membres; moi carbu.membres; v text := regexp_replace(coalesce(p_tel, ''), '[^0-9+]', '', 'g');
begin
  select * into m from carbu.membres where id = p_membre and actif;
  if not found then raise exception 'Personne introuvable dans l''équipe.'; end if;
  moi := carbu.moi(m.structure_id);
  if m.id <> moi.id and not carbu.peut(moi, 'equipe') then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if v <> '' and v !~ '^\+?[0-9]{6,15}$' then raise exception 'Numéro de téléphone pas valable.'; end if;
  update carbu.membres set telephone = v where id = m.id;
end $$;

-- Le nombre de jours de congés par an (période du 1er juin au 31 mai). Vide : pas de suivi.
create or replace function public.pro_conges_an(p_membre uuid, p_jours numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare m carbu.membres; moi carbu.membres;
begin
  select * into m from carbu.membres where id = p_membre and actif;
  if not found then raise exception 'Personne introuvable dans l''équipe.'; end if;
  moi := carbu.moi(m.structure_id);
  if not (carbu.peut(moi, 'equipe') or carbu.peut(moi, 'trajets')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_jours is not null and p_jours not between 0 and 60 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  update carbu.membres set conges_an = p_jours where id = m.id;
end $$;

-- Heures par semaine prévues au contrat : au-delà, ce sont des heures supplémentaires.
create or replace function public.pro_heures_semaine(p_structure uuid, p_heures numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if not (carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_heures is null or p_heures not between 1 and 60 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  update carbu.structures set heures_semaine = p_heures where id = p_structure;
end $$;

-- Paquet 17 : la discussion de chaque chantier. Texte, photo ou message vocal, mention d'un collègue, message urgent, et qui l'a lu.
create table if not exists carbu.fil (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  projet_id uuid not null references carbu.projets on delete cascade,
  de_membre uuid not null references carbu.membres on delete cascade,
  texte text not null default '' check (length(texte) <= 2000),
  urgent boolean not null default false,
  mentions uuid[] not null default '{}',
  cree_le timestamptz not null default now()
);
create index if not exists fil_projet on carbu.fil (structure_id, projet_id, cree_le desc);
alter table carbu.fil enable row level security;

create table if not exists carbu.fil_pieces (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  fil_id uuid not null references carbu.fil on delete cascade,
  mime text not null check (mime in ('image/jpeg', 'audio/webm', 'audio/mp4', 'audio/ogg')),
  donnees bytea not null,
  taille int not null
);
create unique index if not exists fil_pieces_fil on carbu.fil_pieces (fil_id);
alter table carbu.fil_pieces enable row level security;

create table if not exists carbu.fil_lus (
  membre_id uuid not null references carbu.membres on delete cascade,
  projet_id uuid not null references carbu.projets on delete cascade,
  lu_le timestamptz not null default now(),
  primary key (membre_id, projet_id)
);
alter table carbu.fil_lus enable row level security;

-- Écrire dans la discussion d'un chantier. Une photo ou un message vocal d'une minute au plus peut accompagner le texte.
create or replace function public.pro_fil_ecrire(p_projet uuid, p_texte text, p_urgent boolean default false, p_mentions uuid[] default '{}', p_piece text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres; v_id uuid; v_mime text; v_donnees bytea; d record;
begin
  select structure_id into v_structure from carbu.projets where id = p_projet;
  if v_structure is null then raise exception 'Chantier introuvable.'; end if;
  moi := carbu.moi(v_structure);
  if length(trim(coalesce(p_texte, ''))) = 0 and p_piece is null then raise exception 'Écrivez un message.'; end if;
  if p_piece is not null then
    v_mime := substring(p_piece from '^data:(audio/(?:webm|mp4|ogg));base64,');
    if v_mime is not null then
      if length(p_piece) > 1500000 then raise exception 'Le message vocal est trop long (une minute au plus).'; end if;
      begin
        v_donnees := decode(substr(p_piece, length('data:;base64,') + length(v_mime) + 1), 'base64');
      exception when others then raise exception 'Ce fichier est abîmé. Choisissez-en un autre.'; end;
    else
      select * into d from carbu.decoder(p_piece, false);
      v_mime := d.mime; v_donnees := d.donnees;
    end if;
    perform carbu.verifier_place(v_structure, length(v_donnees) + (select coalesce(sum(taille), 0)::int from carbu.fil_pieces where structure_id = v_structure));
  end if;
  if (select count(*) from carbu.fil where projet_id = p_projet) >= 5000 then raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.'; end if;
  insert into carbu.fil (structure_id, projet_id, de_membre, texte, urgent, mentions)
    values (v_structure, p_projet, moi.id, left(trim(coalesce(p_texte, '')), 2000), coalesce(p_urgent, false),
      coalesce((select array_agg(id) from carbu.membres where structure_id = v_structure and actif and id = any(coalesce(p_mentions, '{}')) and id <> moi.id), '{}'))
    returning id into v_id;
  if v_donnees is not null then
    insert into carbu.fil_pieces (structure_id, fil_id, mime, donnees, taille) values (v_structure, v_id, v_mime, v_donnees, length(v_donnees));
  end if;
  insert into carbu.fil_lus (membre_id, projet_id, lu_le) values (moi.id, p_projet, now())
    on conflict (membre_id, projet_id) do update set lu_le = now();
  return v_id;
end $$;

-- J'ai lu la discussion de ce chantier.
create or replace function public.pro_fil_lu(p_projet uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres;
begin
  select structure_id into v_structure from carbu.projets where id = p_projet;
  if v_structure is null then raise exception 'Chantier introuvable.'; end if;
  moi := carbu.moi(v_structure);
  insert into carbu.fil_lus (membre_id, projet_id, lu_le) values (moi.id, p_projet, now())
    on conflict (membre_id, projet_id) do update set lu_le = now();
end $$;

-- La photo ou le message vocal d'un message, pour l'afficher.
create or replace function public.pro_fil_piece(p_fil uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare x carbu.fil_pieces;
begin
  select * into x from carbu.fil_pieces where fil_id = p_fil;
  if not found then return null; end if;
  perform carbu.moi(x.structure_id);
  return 'data:' || x.mime || ';base64,' || replace(encode(x.donnees, 'base64'), chr(10), '');
end $$;

-- Retirer un message : son auteur, ou un responsable.
create or replace function public.pro_fil_retirer(p_fil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f carbu.fil; moi carbu.membres;
begin
  select * into f from carbu.fil where id = p_fil;
  if not found then return; end if;
  moi := carbu.moi(f.structure_id);
  if f.de_membre <> moi.id and not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  delete from carbu.fil where id = f.id;
end $$;

-- Paquet 18 : droits fins. Le responsable peut cacher à une personne les prix d'achat, les marges, les devis et factures ou les heures de l'équipe.
-- Un chantier peut être réservé à son équipe : les salariés ne voient alors que les chantiers où ils sont.
alter table carbu.membres add column if not exists masquer text[] not null default '{}' check (masquer <@ array['prix', 'marges', 'devis', 'heures']);
alter table carbu.projets add column if not exists affectes uuid[] not null default '{}';

-- Un chantier est visible par les responsables, et par tout le monde s'il n'a pas d'équipe ; sinon seulement par son équipe.
create or replace function carbu.voit_projet(moi carbu.membres, p_affectes uuid[]) returns boolean
language sql immutable set search_path = '' as $$
  select carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite') or carbu.peut(moi, 'entretien')
    or cardinality(coalesce(p_affectes, '{}')) = 0 or moi.id = any(p_affectes)
$$;

create or replace function public.pro_masquer(p_membre uuid, p_masquer text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v carbu.membres; moi carbu.membres;
begin
  select * into v from carbu.membres where id = p_membre and actif;
  if not found then raise exception 'Personne introuvable dans l''équipe.'; end if;
  moi := carbu.exiger(v.structure_id, 'equipe');
  if v.role = 'patron' then raise exception 'Le compte du responsable ne peut pas être modifié.'; end if;
  if v.id = moi.id then raise exception 'Vous ne pouvez pas modifier vos propres droits.'; end if;
  if not (coalesce(p_masquer, '{}') <@ array['prix', 'marges', 'devis', 'heures']) then raise exception 'Cette action n''est pas possible.'; end if;
  -- Un responsable non patron ne peut pas ouvrir à quelqu'un ce qui lui est caché.
  if moi.role <> 'patron' and not (moi.masquer <@ coalesce(p_masquer, '{}')) then raise exception 'Vous ne pouvez pas changer un droit que vous n''avez pas.'; end if;
  update carbu.membres set masquer = coalesce((select array_agg(distinct x) from unnest(p_masquer) x), '{}') where id = v.id;
end $$;

-- L'équipe d'un chantier (vide : visible par tous).
create or replace function public.pro_equipe_chantier(p_projet uuid, p_membres uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres;
begin
  select structure_id into v_structure from carbu.projets where id = p_projet;
  if v_structure is null then raise exception 'Chantier introuvable.'; end if;
  moi := carbu.moi(v_structure);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  update carbu.projets set affectes = coalesce((select array_agg(id) from carbu.membres where structure_id = v_structure and actif and id = any(coalesce(p_membres, '{}'))), '{}')
    where id = p_projet;
end $$;

-- Paquet 19 : chacun choisit ce qui arrive sur son téléphone (même application fermée).
alter table carbu.membres add column if not exists push text[] not null default array['message', 'probleme', 'urgent', 'mention']
  check (push <@ array['message', 'probleme', 'urgent', 'mention', 'fil']);
alter table carbu.fil add column if not exists pousse_le timestamptz;

create or replace function public.pro_push(p_structure uuid, p_push text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if not (coalesce(p_push, '{}') <@ array['message', 'probleme', 'urgent', 'mention', 'fil']) then raise exception 'Cette action n''est pas possible.'; end if;
  update carbu.membres set push = coalesce((select array_agg(distinct x) from unnest(p_push) x), '{}') where id = moi.id;
end $$;

-- Les téléphones à prévenir pour ce que la personne vient d'envoyer : messages, problèmes, et messages des chantiers.
-- Chacun ne reçoit que ce qu'il a choisi.
create or replace function public.pro_a_prevenir(p_structure uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); r jsonb; r2 jsonb;
begin
  with g as (
    update carbu.messages set pousse_le = now() where structure_id = p_structure and de_membre = moi.id and pousse_le is null and cree_le > now() - interval '10 minutes' returning *
  )
  select coalesce(jsonb_agg(distinct jsonb_build_object('endpoint', a.endpoint, 'p256dh', a.p256dh, 'auth', a.auth, 'langue', a.langue, 'type', g.type, 'de', moi.nom)), '[]') into r
    from g join carbu.membres m on m.structure_id = p_structure and m.actif and m.id <> moi.id
      and ((m.id = g.a_membre and 'message' = any(m.push)) or (g.type = 'probleme' and 'probleme' = any(m.push) and (carbu.peut(m, 'trajets') or carbu.peut(m, 'entretien'))))
    join carbu.appareils a on a.user_id = m.user_id and a.vu_le > now() - interval '90 days';
  with f as (
    update carbu.fil set pousse_le = now() where structure_id = p_structure and de_membre = moi.id and pousse_le is null and cree_le > now() - interval '10 minutes' returning *
  )
  select coalesce(jsonb_agg(distinct jsonb_build_object('endpoint', a.endpoint, 'p256dh', a.p256dh, 'auth', a.auth, 'langue', a.langue, 'de', moi.nom,
      'type', case when m.id = any(f.mentions) and 'mention' = any(m.push) then 'mention' when f.urgent and 'urgent' = any(m.push) then 'urgent' else 'fil' end)), '[]') into r2
    from f join carbu.projets p on p.id = f.projet_id
      join carbu.membres m on m.structure_id = p_structure and m.actif and m.id <> moi.id and carbu.voit_projet(m, p.affectes)
        and ((m.id = any(f.mentions) and 'mention' = any(m.push)) or (f.urgent and 'urgent' = any(m.push)) or 'fil' = any(m.push))
      join carbu.appareils a on a.user_id = m.user_id and a.vu_le > now() - interval '90 days';
  return r || r2;
end $$;

-- Paquet 21 : fidéliser les clients. Ce que le client préfère (montré avant l'intervention), sa remise de client fidèle,
-- le client d'un rendez-vous (pour le rappel la veille) et les entretiens annuels (chaudière, clim, ramonage…).
alter table carbu.clients add column if not exists preferences text not null default '' check (length(preferences) <= 500);
alter table carbu.clients add column if not exists remise numeric(4, 1) check (remise is null or remise between 0 and 50);
alter table carbu.missions add column if not exists client_id uuid references carbu.clients on delete set null;

create table if not exists carbu.contrats_entretien (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  client_id uuid not null references carbu.clients on delete cascade,
  type text not null check (type in ('chaudiere', 'clim', 'ramonage', 'pompe_chaleur', 'alarme', 'video', 'autre')),
  libelle text not null default '' check (length(libelle) <= 120),
  prochain date not null,
  tous_mois int not null default 12 check (tous_mois between 1 and 60),
  fait_le date,
  cree_le timestamptz not null default now()
);
create index if not exists contrats_entretien_structure on carbu.contrats_entretien (structure_id, prochain);
alter table carbu.contrats_entretien enable row level security;

-- Préférences et remise de fidélité d'un client.
create or replace function public.pro_client_fidelite(p_client uuid, p_preferences text, p_remise numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare c carbu.clients; moi carbu.membres;
begin
  select * into c from carbu.clients where id = p_client;
  if not found then raise exception 'Client introuvable.'; end if;
  moi := carbu.moi(c.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_remise is not null and p_remise not between 0 and 50 then raise exception 'La remise doit être entre 0 et 50 %%.'; end if;
  update carbu.clients set preferences = left(trim(coalesce(p_preferences, '')), 500), remise = p_remise where id = c.id;
end $$;

-- Un rendez-vous chez un client : comme une mission, avec le client, pour le rappel de la veille.
create or replace function public.pro_rdv(p_structure uuid, p_jour date, p_membre uuid, p_vehicule uuid, p_titre text,
  p_adresse text, p_detail text, p_heure text, p_ordre int, p_client uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_client is not null and not exists (select 1 from carbu.clients where id = p_client and structure_id = p_structure) then raise exception 'Client introuvable.'; end if;
  perform public.pro_mission(p_structure, null, p_jour, p_membre, p_vehicule, p_titre, p_adresse, p_detail, p_heure, p_ordre);
  select id into v_id from carbu.missions where structure_id = p_structure and jour = p_jour and titre = trim(p_titre) order by cree_le desc limit 1;
  update carbu.missions set client_id = p_client where id = v_id;
  return v_id;
end $$;

-- Entretien annuel d'un client : ajouter, modifier, marquer comme fait (le suivant est calculé), supprimer.
create or replace function public.pro_contrat_entretien(p_structure uuid, p_id uuid, p_client uuid, p_type text, p_libelle text, p_prochain date, p_mois int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid;
begin
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if not exists (select 1 from carbu.clients where id = p_client and structure_id = p_structure) then raise exception 'Client introuvable.'; end if;
  if p_type not in ('chaudiere', 'clim', 'ramonage', 'pompe_chaleur', 'alarme', 'video', 'autre') then raise exception 'Cette action n''est pas possible.'; end if;
  if p_prochain is null or p_prochain not between current_date - 3650 and current_date + 3650 then raise exception 'Cette date n''est pas valable.'; end if;
  if coalesce(p_mois, 12) not between 1 and 60 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  if p_id is null then
    if (select count(*) from carbu.contrats_entretien where structure_id = p_structure) >= 3000 then raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.'; end if;
    insert into carbu.contrats_entretien (structure_id, client_id, type, libelle, prochain, tous_mois)
      values (p_structure, p_client, p_type, left(trim(coalesce(p_libelle, '')), 120), p_prochain, coalesce(p_mois, 12)) returning id into v_id;
  else
    update carbu.contrats_entretien set type = p_type, libelle = left(trim(coalesce(p_libelle, '')), 120), prochain = p_prochain, tous_mois = coalesce(p_mois, 12)
      where id = p_id and structure_id = p_structure returning id into v_id;
    if v_id is null then raise exception 'Cette ligne n''existe plus.'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.pro_contrat_fait(p_id uuid) returns date
language plpgsql security definer set search_path = '' as $$
declare c carbu.contrats_entretien; moi carbu.membres; v date;
begin
  select * into c from carbu.contrats_entretien where id = p_id;
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  moi := carbu.moi(c.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  v := (greatest(current_date, c.prochain - 60) + make_interval(months => c.tous_mois))::date;
  update carbu.contrats_entretien set fait_le = current_date, prochain = v where id = c.id;
  return v;
end $$;

create or replace function public.pro_supprimer_contrat(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c carbu.contrats_entretien; moi carbu.membres;
begin
  select * into c from carbu.contrats_entretien where id = p_id;
  if not found then return; end if;
  moi := carbu.moi(c.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  delete from carbu.contrats_entretien where id = c.id;
end $$;

-- Paquet 22 : métiers. Tournées de ménage chaque semaine avec leur liste à cocher, et passage noté par l'équipe.
create table if not exists carbu.tournees (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  nom text not null check (length(trim(nom)) between 2 and 120),
  jours int[] not null default '{}' check (jours <@ array[1, 2, 3, 4, 5, 6, 7]),
  client_id uuid references carbu.clients on delete set null,
  adresse text not null default '' check (length(adresse) <= 200),
  membre_id uuid references carbu.membres on delete set null,
  taches text[] not null default '{}' check (cardinality(taches) <= 40),
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);
create index if not exists tournees_structure on carbu.tournees (structure_id);
alter table carbu.tournees enable row level security;

create table if not exists carbu.passages (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  tournee_id uuid not null references carbu.tournees on delete cascade,
  jour date not null,
  coches int[] not null default '{}',
  fini_le timestamptz,
  par uuid references carbu.membres on delete set null,
  note text not null default '' check (length(note) <= 500),
  unique (tournee_id, jour)
);
create index if not exists passages_structure on carbu.passages (structure_id, jour);
alter table carbu.passages enable row level security;

-- Le responsable crée ou modifie une tournée : nom, jours de la semaine (1 = lundi), client, adresse, qui la fait, liste des tâches.
create or replace function public.pro_tournee(p_structure uuid, p_id uuid, p_nom text, p_jours int[], p_client uuid, p_adresse text, p_membre uuid, p_taches text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid; v_taches text[];
begin
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Donnez un nom à cette tournée.'; end if;
  if coalesce(cardinality(p_jours), 0) = 0 or not (p_jours <@ array[1, 2, 3, 4, 5, 6, 7]) then raise exception 'Choisissez au moins un jour.'; end if;
  if p_client is not null and not exists (select 1 from carbu.clients where id = p_client and structure_id = p_structure) then raise exception 'Client introuvable.'; end if;
  if p_membre is not null and not exists (select 1 from carbu.membres where id = p_membre and structure_id = p_structure and actif) then raise exception 'Choisissez la personne.'; end if;
  select coalesce(array_agg(left(trim(x), 120)), '{}') into v_taches from unnest(coalesce(p_taches, '{}')) x where length(trim(x)) > 0;
  if cardinality(v_taches) = 0 then raise exception 'Écrivez au moins une tâche.'; end if;
  if cardinality(v_taches) > 40 then raise exception 'Le document est trop long.'; end if;
  if p_id is null then
    if (select count(*) from carbu.tournees where structure_id = p_structure) >= 500 then raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.'; end if;
    insert into carbu.tournees (structure_id, nom, jours, client_id, adresse, membre_id, taches)
      values (p_structure, left(trim(p_nom), 120), (select array_agg(distinct j order by j) from unnest(p_jours) j), p_client, left(trim(coalesce(p_adresse, '')), 200), p_membre, v_taches)
      returning id into v_id;
  else
    update carbu.tournees set nom = left(trim(p_nom), 120), jours = (select array_agg(distinct j order by j) from unnest(p_jours) j), client_id = p_client,
      adresse = left(trim(coalesce(p_adresse, '')), 200), membre_id = p_membre, taches = v_taches
      where id = p_id and structure_id = p_structure returning id into v_id;
    if v_id is null then raise exception 'Cette ligne n''existe plus.'; end if;
  end if;
  return v_id;
end $$;

-- Arrêter une tournée : l'historique des passages reste.
create or replace function public.pro_arreter_tournee(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x carbu.tournees; moi carbu.membres;
begin
  select * into x from carbu.tournees where id = p_id;
  if not found then return; end if;
  moi := carbu.moi(x.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  update carbu.tournees set actif = false where id = x.id;
end $$;

-- Le passage du jour : tâches cochées, terminé ou non, une note. La personne prévue, n'importe qui si personne n'est prévu, ou un responsable.
create or replace function public.pro_passage(p_tournee uuid, p_jour date, p_coches int[], p_fini boolean, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare x carbu.tournees; moi carbu.membres;
begin
  select * into x from carbu.tournees where id = p_tournee and actif;
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  moi := carbu.moi(x.structure_id);
  if x.membre_id is not null and x.membre_id <> moi.id and not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe')) then raise exception 'Cette mission n''est pas la vôtre.'; end if;
  if p_jour is null or p_jour not between current_date - 7 and current_date + 1 then raise exception 'Cette date n''est pas valable.'; end if;
  insert into carbu.passages (structure_id, tournee_id, jour, coches, fini_le, par, note)
    values (x.structure_id, x.id, p_jour, coalesce((select array_agg(distinct c) from unnest(p_coches) c where c between 0 and cardinality(x.taches) - 1), '{}'),
      case when p_fini then now() end, moi.id, left(trim(coalesce(p_note, '')), 500))
    on conflict (tournee_id, jour) do update set coches = excluded.coches, fini_le = case when p_fini then coalesce(carbu.passages.fini_le, now()) end,
      par = moi.id, note = excluded.note;
end $$;

-- Paquet 24 : alarme et vidéosurveillance. Le matériel posé chez le client (jamais les codes d'accès),
-- et la panne signalée par le client depuis son espace, avec une photo.
create table if not exists carbu.equipements (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  client_id uuid not null references carbu.clients on delete cascade,
  type text not null check (type in ('centrale', 'detecteur', 'sirene', 'camera', 'enregistreur', 'clavier', 'badge', 'autre')),
  modele text not null default '' check (length(modele) <= 120),
  numero_serie text not null default '' check (length(numero_serie) <= 80),
  emplacement text not null default '' check (length(emplacement) <= 120),
  pose_le date,
  garantie_fin date,
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);
create index if not exists equipements_structure on carbu.equipements (structure_id, client_id);
alter table carbu.equipements enable row level security;
alter table carbu.demandes_client add column if not exists panne boolean not null default false;
alter table carbu.demandes_client add column if not exists equipement_id uuid references carbu.equipements on delete set null;

-- Ajouter ou modifier un appareil posé chez un client. Aucun code ni mot de passe n'est enregistré.
create or replace function public.pro_equipement(p_structure uuid, p_id uuid, p_client uuid, p_type text, p_modele text, p_serie text,
  p_emplacement text, p_pose date, p_garantie date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v_id uuid;
begin
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if not exists (select 1 from carbu.clients where id = p_client and structure_id = p_structure) then raise exception 'Client introuvable.'; end if;
  if p_type not in ('centrale', 'detecteur', 'sirene', 'camera', 'enregistreur', 'clavier', 'badge', 'autre') then raise exception 'Cette action n''est pas possible.'; end if;
  if (p_pose is not null and p_pose not between current_date - 7300 and current_date + 365) or (p_garantie is not null and p_garantie not between current_date - 7300 and current_date + 7300) then
    raise exception 'Cette date n''est pas valable.';
  end if;
  if p_id is null then
    if (select count(*) from carbu.equipements where structure_id = p_structure) >= 5000 then raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.'; end if;
    insert into carbu.equipements (structure_id, client_id, type, modele, numero_serie, emplacement, pose_le, garantie_fin)
      values (p_structure, p_client, p_type, left(trim(coalesce(p_modele, '')), 120), left(trim(coalesce(p_serie, '')), 80), left(trim(coalesce(p_emplacement, '')), 120), p_pose, p_garantie)
      returning id into v_id;
  else
    update carbu.equipements set type = p_type, modele = left(trim(coalesce(p_modele, '')), 120), numero_serie = left(trim(coalesce(p_serie, '')), 80),
      emplacement = left(trim(coalesce(p_emplacement, '')), 120), pose_le = p_pose, garantie_fin = p_garantie
      where id = p_id and structure_id = p_structure returning id into v_id;
    if v_id is null then raise exception 'Cette ligne n''existe plus.'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.pro_retirer_equipement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x carbu.equipements; moi carbu.membres;
begin
  select * into x from carbu.equipements where id = p_id;
  if not found then return; end if;
  moi := carbu.moi(x.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  update carbu.equipements set actif = false where id = x.id;
end $$;

-- Depuis son espace, le client signale une panne (avec une photo s'il veut). L'entreprise la voit en urgent.
create or replace function public.pro_espace_panne(p_lien text, p_texte text, p_photo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_client uuid;
begin
  perform public.pro_espace_demande(p_lien, p_texte, p_photo, null);
  select id into v_client from carbu.clients where lien = p_lien;
  update carbu.demandes_client set panne = true
    where id = (select id from carbu.demandes_client where client_id = v_client order by cree_le desc limit 1);
end $$;

-- Idée 41 : durée prévue d'un chantier, comparée au temps passé (pointages de l'équipe sur ce chantier).
alter table carbu.projets add column if not exists heures_prevues numeric(7, 1) check (heures_prevues is null or heures_prevues between 0.5 and 100000);

create or replace function public.pro_heures_prevues(p_projet uuid, p_heures numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres;
begin
  select structure_id into v_structure from carbu.projets where id = p_projet;
  if v_structure is null then raise exception 'Chantier introuvable.'; end if;
  moi := carbu.moi(v_structure);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_heures is not null and p_heures not between 0.5 and 100000 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  update carbu.projets set heures_prevues = p_heures where id = p_projet;
end $$;

-- Paquet 27 : l'entreprise propose des créneaux libres ; le client en choisit un depuis son espace (sans compte) ;
-- la demande arrive dans la cloche, et l'entreprise confirme (le rendez-vous est mis au planning) ou refuse (le créneau redevient libre).
create table if not exists carbu.creneaux (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  jour date not null,
  heure text not null check (heure ~ '^[0-2][0-9]:[0-5][0-9]$'),
  duree int not null default 60 check (duree between 15 and 600),
  client_id uuid references carbu.clients on delete set null,
  motif text not null default '' check (length(motif) <= 300),
  pris_le timestamptz,
  confirme_le timestamptz,
  mission_id uuid references carbu.missions on delete set null,
  cree_le timestamptz not null default now()
);
create index if not exists creneaux_structure on carbu.creneaux (structure_id, jour);
alter table carbu.creneaux enable row level security;

-- Proposer un créneau libre.
create or replace function public.pro_creneau(p_structure uuid, p_jour date, p_heure text, p_duree int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform carbu.exiger(p_structure, 'trajets');
  if p_jour is null or p_jour < current_date or p_jour > current_date + 180 then raise exception 'Cette date n''est pas valable.'; end if;
  if coalesce(p_heure, '') !~ '^[0-2][0-9]:[0-5][0-9]$' or left(p_heure, 2)::int > 23 then raise exception 'Indiquez l''heure.'; end if;
  if coalesce(p_duree, 60) not between 15 and 600 then raise exception 'Une quantité ou un prix n''est pas valable.'; end if;
  if exists (select 1 from carbu.creneaux where structure_id = p_structure and jour = p_jour and heure = p_heure) then raise exception 'Ce créneau existe déjà.'; end if;
  if (select count(*) from carbu.creneaux where structure_id = p_structure and jour >= current_date) >= 300 then raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.'; end if;
  insert into carbu.creneaux (structure_id, jour, heure, duree) values (p_structure, p_jour, p_heure, coalesce(p_duree, 60)) returning id into v_id;
  return v_id;
end $$;

-- Retirer un créneau qui n'est pas encore confirmé.
create or replace function public.pro_retirer_creneau(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c carbu.creneaux;
begin
  select * into c from carbu.creneaux where id = p_id;
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  perform carbu.exiger(c.structure_id, 'trajets');
  if c.confirme_le is not null then raise exception 'Ce rendez-vous est confirmé : retirez-le du planning.'; end if;
  delete from carbu.creneaux where id = c.id;
end $$;

-- Confirmer (le rendez-vous va au planning) ou refuser (le créneau redevient libre).
create or replace function public.pro_creneau_repondre(p_id uuid, p_accepte boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c carbu.creneaux; cl carbu.clients; v_id uuid;
begin
  select * into c from carbu.creneaux where id = p_id for update;
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  perform carbu.exiger(c.structure_id, 'trajets');
  if c.client_id is null then raise exception 'Personne n''a encore choisi ce créneau.'; end if;
  if c.confirme_le is not null then return c.mission_id; end if;
  if not coalesce(p_accepte, false) then
    update carbu.creneaux set client_id = null, motif = '', pris_le = null where id = c.id;
    return null;
  end if;
  select * into cl from carbu.clients where id = c.client_id;
  v_id := public.pro_rdv(c.structure_id, c.jour, null, null, left(cl.nom, 120), cl.adresse, c.motif, c.heure, 0, cl.id);
  update carbu.creneaux set confirme_le = now(), mission_id = v_id where id = c.id;
  return v_id;
end $$;

-- Le client, avec le lien de son espace : les créneaux libres et les siens.
create or replace function public.pro_espace_creneaux(p_lien text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c carbu.clients;
begin
  if coalesce(length(p_lien), 0) <> 64 then raise exception 'Ce lien n''est pas valable.'; end if;
  select * into c from carbu.clients where lien = p_lien;
  if not found then raise exception 'Ce lien n''est pas valable, ou il a été remplacé.'; end if;
  return jsonb_build_object(
    'libres', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'jour', x.jour, 'heure', x.heure, 'duree', x.duree) order by x.jour, x.heure), '[]')
      from carbu.creneaux x where x.structure_id = c.structure_id and x.client_id is null and x.jour > current_date and x.jour <= current_date + 180),
    'miens', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'jour', x.jour, 'heure', x.heure, 'duree', x.duree, 'motif', x.motif,
        'confirme', x.confirme_le is not null) order by x.jour, x.heure), '[]')
      from carbu.creneaux x where x.client_id = c.id and x.jour >= current_date));
end $$;

-- Le client choisit un créneau (ou annule sa demande pas encore confirmée). 3 demandes en attente au plus.
create or replace function public.pro_espace_creneau(p_lien text, p_creneau uuid, p_motif text default '', p_annuler boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare c carbu.clients; x carbu.creneaux;
begin
  if coalesce(length(p_lien), 0) <> 64 then raise exception 'Ce lien n''est pas valable.'; end if;
  select * into c from carbu.clients where lien = p_lien;
  if not found then raise exception 'Ce lien n''est pas valable, ou il a été remplacé.'; end if;
  select * into x from carbu.creneaux where id = p_creneau and structure_id = c.structure_id for update;
  if not found then raise exception 'Ce créneau n''est plus disponible.'; end if;
  if coalesce(p_annuler, false) then
    if x.client_id is distinct from c.id or x.confirme_le is not null then raise exception 'Appelez l''entreprise pour changer ce rendez-vous.'; end if;
    update carbu.creneaux set client_id = null, motif = '', pris_le = null where id = x.id;
    return;
  end if;
  if x.client_id is not null or x.jour <= current_date then raise exception 'Ce créneau n''est plus disponible.'; end if;
  if (select count(*) from carbu.creneaux where client_id = c.id and confirme_le is null and jour >= current_date) >= 3 then
    raise exception 'Vous avez déjà 3 demandes en attente. Attendez la réponse de l''entreprise.';
  end if;
  update carbu.creneaux set client_id = c.id, motif = left(trim(coalesce(p_motif, '')), 300), pris_le = now() where id = x.id;
end $$;

-- Paquet 28 : toutes les interventions faites chez un client, pour l'historique du logement.
create or replace function public.pro_historique_client(p_client uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c carbu.clients; moi carbu.membres;
begin
  select * into c from carbu.clients where id = p_client;
  if not found then raise exception 'Client introuvable.'; end if;
  moi := carbu.moi(c.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'comptabilite') or carbu.peut(moi, 'equipe')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('jour', m.jour, 'heure', m.heure, 'detail', m.detail, 'fait', m.fait_le, 'note', m.note) order by m.jour desc), '[]')
    from (select * from carbu.missions where structure_id = c.structure_id
      and (client_id = c.id or (c.adresse <> '' and lower(regexp_replace(trim(adresse), '\s+', ' ', 'g')) = lower(regexp_replace(trim(c.adresse), '\s+', ' ', 'g'))))
      order by jour desc limit 200) m);
end $$;

-- Paquet 30 : du devis signé au chantier en un geste. Le chantier reçoit le client, l'adresse, les heures prévues,
-- les tâches (lignes en heures ou au forfait) et les matériaux (les autres lignes, avec le prix d'achat noté).
alter table carbu.ventes add column if not exists projet_id uuid references carbu.projets on delete set null;

create or replace function public.pro_chantier_depuis_devis(p_vente uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v carbu.ventes; moi carbu.membres; v_id uuid; l jsonb; nom text; h numeric := 0; n int := 0;
begin
  select * into v from carbu.ventes where id = p_vente for update;
  if not found or v.type <> 'devis' or v.statut = 'brouillon' then raise exception 'Ce document n''est plus disponible.'; end if;
  moi := carbu.moi(v.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if v.projet_id is not null and exists (select 1 from carbu.projets where id = v.projet_id) then return v.projet_id; end if;
  if (select count(*) from carbu.projets where structure_id = v.structure_id and actif) >= 200 then raise exception 'Vous avez déjà 200 chantiers ou clients actifs. Terminez-en un.'; end if;
  if (select count(*) from carbu.elements where structure_id = v.structure_id) + jsonb_array_length(v.lignes) > 5000 then raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.'; end if;
  nom := left(trim(coalesce(nullif(trim(v.objet), ''), nullif(trim(v.client->>'nom'), ''), 'Devis ' || coalesce(v.numero, ''))), 120);
  if length(nom) < 2 then nom := 'Chantier'; end if;
  for l in select x from jsonb_array_elements(v.lignes) x loop
    if coalesce((l->>'titre')::boolean, false) then continue; end if;
    if lower(coalesce(l->>'unite', '')) in ('h', 'heure', 'heures') then h := h + coalesce((l->>'quantite')::numeric, 0); end if;
  end loop;
  insert into carbu.projets (structure_id, nom, adresse, client_id, heures_prevues)
    values (v.structure_id, nom, left(coalesce(nullif(trim(v.details->>'chantier'), ''), trim(coalesce(v.client->>'adresse', ''))), 200), v.client_id,
      case when h between 0.5 and 100000 then round(h, 1) end)
    returning id into v_id;
  for l in select x from jsonb_array_elements(v.lignes) x loop
    if coalesce((l->>'titre')::boolean, false) or length(trim(coalesce(l->>'designation', ''))) < 1 then continue; end if;
    n := n + 1;
    if lower(coalesce(l->>'unite', '')) in ('h', 'heure', 'heures', 'forfait', 'jour') then
      insert into carbu.elements (structure_id, sorte, projet_id, libelle, cree_par) values (v.structure_id, 'tache', v_id, left(trim(l->>'designation'), 200), moi.id);
    else
      insert into carbu.elements (structure_id, sorte, projet_id, libelle, quantite, unite, prix_ht, cree_par)
        values (v.structure_id, 'materiau', v_id, left(trim(l->>'designation'), 200),
          case when abs(coalesce((l->>'quantite')::numeric, 0)) <= 1000000 then (l->>'quantite')::numeric end, left(trim(coalesce(l->>'unite', '')), 20),
          case when abs(coalesce((l->>'achat')::numeric, 0)) <= 1000000 then (l->>'achat')::numeric end, moi.id);
    end if;
  end loop;
  update carbu.ventes set projet_id = v_id where id = v.id;
  return v_id;
end $$;

-- Paquet 39 : le matériel posé chez le client pour tous les métiers (chauffe-eau, chaudière, clim, VMC, tableau électrique…),
-- avec sa garantie. Le genre précise un appareil noté « autre ».
alter table carbu.equipements add column if not exists genre text not null default ''
  check (genre in ('', 'chauffe_eau', 'chaudiere', 'pompe_chaleur', 'clim', 'adoucisseur', 'vmc', 'tableau_electrique', 'radiateur', 'robinetterie', 'sanitaire'));

create or replace function public.pro_appareil_genre(p_id uuid, p_genre text) returns void
language plpgsql security definer set search_path = '' as $$
declare e carbu.equipements; moi carbu.membres;
begin
  select * into e from carbu.equipements where id = p_id;
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  moi := carbu.moi(e.structure_id);
  if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien') or carbu.peut(moi, 'equipe') or carbu.peut(moi, 'comptabilite')) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if coalesce(p_genre, '') not in ('', 'chauffe_eau', 'chaudiere', 'pompe_chaleur', 'clim', 'adoucisseur', 'vmc', 'tableau_electrique', 'radiateur', 'robinetterie', 'sanitaire') then raise exception 'Cette action n''est pas possible.'; end if;
  if coalesce(p_genre, '') <> '' and e.type <> 'autre' then raise exception 'Cette action n''est pas possible.'; end if;
  update carbu.equipements set genre = coalesce(p_genre, '') where id = e.id;
end $$;

-- Paquet 48 : la comptabilité sur demande, d'une date à une autre (5 ans au plus). Recettes : factures et avoirs émis.
-- Dépenses : carburant, frais (péage, repas, matériel…), avances versées. Réservé à qui a le droit « comptabilité ».
create or replace function public.pro_compta(p_structure uuid, p_du date, p_au date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if not carbu.peut(moi, 'comptabilite') or 'prix' = any(moi.masquer) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p_du is null or p_au is null or p_au < p_du or p_au - p_du > 1830 then raise exception 'Cette date n''est pas valable.'; end if;
  return jsonb_build_object(
    'ventes', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'type', v.type, 'numero', v.numero, 'le', v.emis_le, 'client', v.client->>'nom', 'client_id', v.client_id,
        'objet', v.objet, 'ht', v.total_ht, 'tva', v.total_tva, 'ttc', v.total_ttc, 'statut', v.statut, 'categorie', v.categorie, 'echeance', v.echeance,
        'mode', v.details->>'mode_paiement', 'acompte', v.conditions->>'acompte', 'projet', (select d.projet_id from carbu.ventes d where d.id = v.source_id)) order by v.emis_le), '[]')
      from carbu.ventes v where v.structure_id = p_structure and v.type in ('facture', 'avoir') and v.statut <> 'brouillon'
        and v.emis_le >= p_du and v.emis_le < p_au + 1),
    'devis', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'numero', v.numero, 'le', v.emis_le, 'client', v.client->>'nom', 'ht', v.total_ht, 'ttc', v.total_ttc,
        'statut', v.statut, 'accepte', v.accepte_le) order by v.emis_le), '[]')
      from carbu.ventes v where v.structure_id = p_structure and v.type = 'devis' and v.statut <> 'brouillon' and v.emis_le >= p_du and v.emis_le < p_au + 1),
    'carburant', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'le', t.quand, 'montant', t.montant, 'litres', t.litres, 'taux', t.taux_tva, 'recup', t.tva_pct,
        'carburant', t.carburant, 'station', t.station, 'numero', t.numero, 'plaque', ve.plaque, 'membre', m.nom, 'projet', t.projet_id) order by t.quand), '[]')
      from carbu.tickets t left join carbu.vehicules ve on ve.id = t.vehicule_id left join carbu.membres m on m.id = t.membre_id
      where t.structure_id = p_structure and t.annule_le is null and t.quand >= p_du and t.quand < p_au + 1),
    'frais', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'le', f.quand, 'type', f.type, 'montant', f.montant, 'tva', f.tva, 'detail', f.detail, 'numero', f.numero,
        'plaque', coalesce(ve.plaque, nullif(f.plaque_libre, '')), 'membre', m.nom, 'projet', f.projet_id) order by f.quand), '[]')
      from carbu.frais f left join carbu.vehicules ve on ve.id = f.vehicule_id left join carbu.membres m on m.id = f.membre_id
      where f.structure_id = p_structure and f.annule_le is null and f.quand >= p_du and f.quand < p_au + 1),
    'avances', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'le', a.le, 'montant', a.montant, 'detail', a.detail, 'membre', m.nom) order by a.le), '[]')
      from carbu.avances a left join carbu.membres m on m.id = a.membre_id where a.structure_id = p_structure and a.le between p_du and p_au));
end $$;

-- Paquet 50 : vos réglages suivent votre compte (unités, réponses rapides, zones, taux de charges, liste « avant de partir »,
-- factures notées payées…). Ils sont propres à chaque personne et ne contiennent ni mot de passe ni code.
alter table carbu.membres add column if not exists reglages jsonb not null default '{}';

create or replace function public.pro_reglage(p_structure uuid, p_cle text, p_valeur text) returns void
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); v jsonb;
begin
  if coalesce(p_cle, '') !~ '^pro-[a-z0-9-]{2,60}$' then raise exception 'Cette action n''est pas possible.'; end if;
  if length(coalesce(p_valeur, '')) > 20000 then raise exception 'Ce réglage est trop long.'; end if;
  begin v := p_valeur::jsonb; exception when others then raise exception 'Cette action n''est pas possible.'; end;
  if (select count(*) from jsonb_object_keys(moi.reglages)) >= 60 and not moi.reglages ? p_cle then raise exception 'Vous avez trop de réglages.'; end if;
  update carbu.membres set reglages = case when v is null then reglages - p_cle else reglages || jsonb_build_object(p_cle, v) end where id = moi.id;
end $$;

-- Paquet 55 : les papiers de l'équipe. Le responsable envoie à chaque salarié sa fiche de paie, son contrat de travail, un avenant.
-- Le salarié envoie au responsable ses justificatifs d'absence et le volet « employeur » de son arrêt de travail (sans motif médical).
-- Chaque papier n'est vu que par le salarié concerné et le responsable de l'entreprise. Les justificatifs s'effacent seuls après 2 ans.
create table if not exists carbu.papiers_rh (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid not null references carbu.structures on delete cascade,
  membre_id uuid not null references carbu.membres on delete cascade,
  sorte text not null check (sorte in ('paie', 'contrat', 'avenant', 'justificatif', 'arret', 'autre')),
  titre text not null default '' check (length(titre) <= 120),
  periode text not null default '' check (length(periode) <= 20),
  absence_id uuid references carbu.absences on delete set null,
  mime text not null check (mime in ('image/jpeg', 'application/pdf')),
  fichier bytea not null,
  depose_par uuid references carbu.membres on delete set null,
  lu_le timestamptz,
  efface_le date,
  cree_le timestamptz not null default now()
);
create index if not exists papiers_rh_structure on carbu.papiers_rh (structure_id, membre_id, cree_le desc);
alter table carbu.papiers_rh enable row level security;

create or replace function public.pro_papier_deposer(p_structure uuid, p_membre uuid, p_sorte text, p_titre text, p_periode text, p_fichier text, p_absence uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure); f record; v_id uuid; patron boolean;
begin
  patron := moi.role = 'patron';
  if not exists (select 1 from carbu.membres where id = p_membre and structure_id = p_structure) then raise exception 'Choisissez la personne.'; end if;
  if p_sorte in ('paie', 'contrat', 'avenant', 'autre') then
    if not patron then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  elsif p_sorte in ('justificatif', 'arret') then
    if p_membre <> moi.id and not patron then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  else raise exception 'Cette action n''est pas possible.'; end if;
  if p_absence is not null and not exists (select 1 from carbu.absences where id = p_absence and membre_id = p_membre) then raise exception 'Cette ligne n''existe plus.'; end if;
  delete from carbu.papiers_rh where structure_id = p_structure and efface_le < current_date;
  select * into f from carbu.decoder(p_fichier, true);
  perform carbu.verifier_place(p_structure, length(f.donnees) + (select coalesce(sum(length(fichier)), 0)::int from carbu.papiers_rh where structure_id = p_structure));
  if (select count(*) from carbu.papiers_rh where structure_id = p_structure) >= 3000 then raise exception 'Vos listes sont pleines. Supprimez des lignes terminées.'; end if;
  insert into carbu.papiers_rh (structure_id, membre_id, sorte, titre, periode, absence_id, mime, fichier, depose_par, efface_le)
    values (p_structure, p_membre, p_sorte, left(trim(coalesce(p_titre, '')), 120), left(trim(coalesce(p_periode, '')), 20), p_absence, f.mime, f.donnees, moi.id,
      case when p_sorte in ('justificatif', 'arret') then current_date + 730 end)
    returning id into v_id;
  return v_id;
end $$;

-- La liste (sans les fichiers) : le responsable voit tout, chaque salarié ne voit que les siens.
create or replace function public.pro_papiers(p_structure uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  delete from carbu.papiers_rh where structure_id = p_structure and efface_le < current_date;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'membre', p.membre_id, 'nom', m.nom, 'sorte', p.sorte, 'titre', p.titre, 'periode', p.periode,
      'absence', p.absence_id, 'mime', p.mime, 'taille', length(p.fichier), 'par', d.nom, 'lu', p.lu_le, 'efface', p.efface_le, 'cree', p.cree_le) order by p.cree_le desc), '[]')
    from carbu.papiers_rh p join carbu.membres m on m.id = p.membre_id left join carbu.membres d on d.id = p.depose_par
    where p.structure_id = p_structure and (moi.role = 'patron' or p.membre_id = moi.id));
end $$;

-- Le fichier, pour le voir ou l'enregistrer. Quand le salarié ouvre le sien, il est noté « lu ».
create or replace function public.pro_papier_fichier(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare p carbu.papiers_rh; moi carbu.membres;
begin
  select * into p from carbu.papiers_rh where id = p_id;
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  moi := carbu.moi(p.structure_id);
  if moi.role <> 'patron' and p.membre_id <> moi.id then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  if p.lu_le is null and p.depose_par is distinct from moi.id then update carbu.papiers_rh set lu_le = now() where id = p.id; end if;
  return 'data:' || p.mime || ';base64,' || replace(encode(p.fichier, 'base64'), E'\n', '');
end $$;

-- Retirer : le responsable, ou le salarié pour un justificatif qu'il a envoyé lui-même.
create or replace function public.pro_papier_retirer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p carbu.papiers_rh; moi carbu.membres;
begin
  select * into p from carbu.papiers_rh where id = p_id;
  if not found then raise exception 'Cette ligne n''existe plus.'; end if;
  moi := carbu.moi(p.structure_id);
  if not (moi.role = 'patron' or (p.depose_par = moi.id and p.sorte in ('justificatif', 'arret'))) then raise exception 'Vous n''avez pas le droit de faire cette action.'; end if;
  delete from carbu.papiers_rh where id = p.id;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'carbu' or (n.nspname = 'public' and (p.proname like 'pro\_%' or p.proname like 'fx\_%')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then
      execute format('grant execute on function %s to authenticated', f.sig);
      if f.proname in ('pro_voir_invitation', 'fx_signaler', 'fx_lire', 'pro_devis_public', 'pro_devis_signer', 'pro_chantier_public', 'pro_chantier_tache', 'pro_espace_client', 'pro_espace_document', 'pro_espace_demande', 'pro_espace_panne', 'pro_espace_creneaux', 'pro_espace_creneau') then execute format('grant execute on function %s to anon', f.sig); end if;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
