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
  foreach t in array array['structures','membres','depots','vehicules','attributions','evenements','messages','entretiens','tickets','ticket_photos','signalements','envois','secret'] loop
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

/* ------------------------------ Comptes et accès ---------------------------- */

create or replace function public.pro_mes_espaces() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'nom', s.nom) order by s.cree_le), '[]')
  from carbu.membres m join carbu.structures s on s.id = m.structure_id
  where m.user_id = auth.uid() and m.actif
$$;

create or replace function public.pro_creer_structure(p_nom text, p_secteur text, p_responsable text, p_telephone text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_email text;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Indiquez le nom de la structure.'; end if;
  if length(trim(coalesce(p_responsable, ''))) < 2 then raise exception 'Indiquez le nom du responsable.'; end if;
  if length(regexp_replace(coalesce(p_telephone, ''), '\D', '', 'g')) not between 9 and 15 then
    raise exception 'Indiquez un numéro de téléphone valide.';
  end if;
  if (select count(*) from carbu.membres where user_id = auth.uid() and role = 'patron') >= 5 then
    raise exception 'Un compte peut gérer 5 structures au maximum.';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into carbu.structures (nom, secteur, responsable, email, telephone)
    values (trim(p_nom), p_secteur, trim(p_responsable), coalesce(v_email, ''), trim(p_telephone)) returning id into v_id;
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

create or replace function public.pro_enregistrer_vehicule(p_structure uuid, p_id uuid, p_plaque text, p_nom text, p_type text,
  p_carburant text, p_reservoir numeric, p_hauteur numeric, p_tva int, p_km int, p_actif boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_plaque text := upper(regexp_replace(coalesce(p_plaque, ''), '\s', '', 'g'));
begin
  perform carbu.exiger(p_structure, 'equipe');
  if length(v_plaque) < 2 then raise exception 'Indiquez la plaque ou un numéro.'; end if;
  if p_reservoir is null or p_reservoir not between 1 and 3000 then raise exception 'La capacité du réservoir doit être entre 1 et 3 000 litres.'; end if;
  if p_hauteur is not null and p_hauteur not between 0.5 and 6 then raise exception 'La hauteur doit être entre 0,5 et 6 mètres.'; end if;
  if p_km is null or p_km not between 0 and 5000000 then raise exception 'Indiquez le kilométrage actuel.'; end if;
  if p_id is null then
    insert into carbu.vehicules (structure_id, plaque, nom, type, carburant, reservoir, hauteur_m, tva_pct, km)
      values (p_structure, v_plaque, trim(coalesce(p_nom, '')), p_type, p_carburant, p_reservoir, p_hauteur, p_tva, p_km);
  else
    if not p_actif and exists (select 1 from carbu.attributions where vehicule_id = p_id and fin is null) then
      raise exception 'Ce véhicule est en cours d''utilisation. Clôturez d''abord le trajet.';
    end if;
    update carbu.vehicules set plaque = v_plaque, nom = trim(coalesce(p_nom, '')), type = p_type, carburant = p_carburant,
      reservoir = p_reservoir, hauteur_m = p_hauteur, tva_pct = p_tva, km = p_km, actif = p_actif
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
  insert into carbu.attributions (structure_id, vehicule_id, membre_id, km_debut)
    values (v.structure_id, v.id, p_membre, p_km) returning * into a;
  update carbu.vehicules set km = p_km where id = v.id;
  perform carbu.noter(a, p_type, p_auteur, p_detail);
  return a.id;
exception when unique_violation then raise exception 'Ce véhicule est déjà pris par quelqu''un.';
end $$;

create or replace function public.pro_prendre(p_vehicule uuid, p_km int, p_lat float8, p_lng float8)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_structure uuid; moi carbu.membres; d record;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  moi := carbu.moi(v_structure);
  select * into d from carbu.depot_proche(v_structure, p_lat, p_lng);
  return carbu.attribuer(p_vehicule, moi.id, p_km, moi.id, 'prise', p_km || ' km' || case
    when p_lat is null then ', position non disponible'
    when d.nom is null then ''
    when d.distance <= d.rayon + 50 then ', dépôt ' || d.nom
    else ', hors dépôt' end);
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

create or replace function carbu.terminer(a carbu.attributions, p_km int, p_type text, p_auteur uuid, p_detail text)
returns void language plpgsql security definer set search_path = '' as $$
declare v carbu.vehicules;
begin
  select * into v from carbu.vehicules where id = a.vehicule_id for update;
  perform carbu.verifier_km(v, p_km);
  update carbu.attributions set fin = greatest(clock_timestamp(), debut), km_fin = p_km, en_pause = false, demande_le = null where id = a.id;
  update carbu.vehicules set km = p_km where id = v.id;
  perform carbu.noter(a, p_type, p_auteur, p_detail);
end $$;

create or replace function public.pro_deposer(p_attribution uuid, p_km int, p_lat float8, p_lng float8, p_precision float8, p_domicile boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare t record; d record;
begin
  select * into t from carbu.mon_trajet(p_attribution);
  if p_domicile then
    if not (t.moi).retour_domicile then raise exception 'Le retour au domicile n''est pas autorisé pour vous.'; end if;
    perform carbu.terminer(t.a, p_km, 'depot', (t.moi).id, p_km || ' km, retour au domicile');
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
  perform carbu.terminer(t.a, p_km, 'depot', (t.moi).id, p_km || ' km, dépôt ' || d.nom);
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
    p_km || ' km, à distance' || coalesce(', ' || nullif(left(trim(p_motif), 300), ''), ''));
end $$;

create or replace function public.pro_qui_conduisait(p_vehicule uuid, p_quand timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  perform carbu.exiger(v_structure, 'trajets');
  return (select jsonb_build_object('nom', m.nom, 'debut', a.debut, 'fin', a.fin, 'km_debut', a.km_debut, 'km_fin', a.km_fin)
    from carbu.attributions a join carbu.membres m on m.id = a.membre_id
    where a.vehicule_id = p_vehicule and a.debut <= p_quand and (a.fin is null or a.fin > p_quand)
    order by a.debut desc limit 1);
end $$;

/* ------------------------------ Messages et entretien ----------------------- */

create or replace function public.pro_message(p_structure uuid, p_type text, p_a uuid, p_vehicule uuid, p_texte text)
returns void language plpgsql security definer set search_path = '' as $$
declare moi carbu.membres := carbu.moi(p_structure);
begin
  if length(trim(coalesce(p_texte, ''))) < 1 then raise exception 'Écrivez un message.'; end if;
  if p_vehicule is not null and not exists (select 1 from carbu.vehicules where id = p_vehicule and structure_id = p_structure) then
    raise exception 'Véhicule introuvable.';
  end if;
  if p_type = 'consigne' then
    if not (carbu.peut(moi, 'trajets') or carbu.peut(moi, 'entretien')) then
      raise exception 'Vous n''avez pas le droit de faire cette action.';
    end if;
    if not exists (select 1 from carbu.membres where id = p_a and structure_id = p_structure and actif) then
      raise exception 'Choisissez à qui envoyer le message.';
    end if;
  end if;
  insert into carbu.messages (structure_id, type, de_membre, a_membre, vehicule_id, texte)
    values (p_structure, p_type, moi.id, case when p_type = 'consigne' then p_a end, p_vehicule, left(trim(p_texte), 1000));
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
end $$;

create or replace function public.pro_entretien(p_vehicule uuid, p_libelle text, p_km int, p_le date)
returns void language plpgsql security definer set search_path = '' as $$
declare v_structure uuid;
begin
  select structure_id into v_structure from carbu.vehicules where id = p_vehicule;
  perform carbu.exiger(v_structure, 'entretien');
  if length(trim(coalesce(p_libelle, ''))) < 2 then raise exception 'Indiquez l''entretien à prévoir.'; end if;
  if p_km is null and p_le is null then raise exception 'Indiquez un kilométrage ou une date.'; end if;
  insert into carbu.entretiens (structure_id, vehicule_id, libelle, km, le) values (v_structure, p_vehicule, trim(p_libelle), p_km, p_le);
end $$;

create or replace function public.pro_entretien_fait(p_entretien uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e carbu.entretiens;
begin
  select * into e from carbu.entretiens where id = p_entretien;
  perform carbu.exiger(e.structure_id, 'entretien');
  update carbu.entretiens set fait_le = coalesce(fait_le, now()) where id = e.id;
end $$;

/* ------------------------------ Tickets de carburant ------------------------ */

-- Ancienne version, sans photo.
drop function if exists public.pro_ticket(uuid, timestamptz, text, text, numeric, numeric, int);

create or replace function public.pro_ticket(p_vehicule uuid, p_quand timestamptz, p_station text, p_carburant text,
  p_litres numeric, p_montant numeric, p_km int, p_photo text default null)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  v carbu.vehicules; moi carbu.membres; prec carbu.tickets; w text[] := '{}'; conso numeric; moyenne numeric; n int; v_id uuid;
begin
  select * into v from carbu.vehicules where id = p_vehicule for update;
  moi := carbu.moi(v.structure_id);
  if p_photo is not null and (length(p_photo) > 400000 or p_photo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then
    raise exception 'Cette photo ne peut pas être enregistrée.';
  end if;
  if p_quand is null or p_quand > now() + interval '5 minutes' then raise exception 'La date du ticket n''est pas valable.'; end if;
  if p_litres is null or p_litres <= 0 or p_litres > 3000 then raise exception 'Indiquez le nombre de litres.'; end if;
  if p_montant is null or p_montant <= 0 or p_montant > 10000 then raise exception 'Indiquez le montant payé.'; end if;

  select * into prec from carbu.tickets
    where vehicule_id = v.id and annule_le is null and quand < p_quand order by quand desc limit 1;

  if p_litres > v.reservoir * 1.05 then
    w := w || format(case when v.carburant = 'Électrique' then 'Plus d''énergie que la batterie (%s kWh)' else 'Plus de litres que le réservoir (%s L)' end,
      replace(trim_scale(v.reservoir)::text, '.', ','));
  end if;
  if p_carburant <> v.carburant then
    w := w || format('%s au lieu de %s', p_carburant, v.carburant);
  end if;
  if not exists (select 1 from carbu.attributions a where a.vehicule_id = v.id
      and a.debut <= p_quand + interval '15 minutes' and (a.fin is null or a.fin >= p_quand - interval '15 minutes')) then
    w := w || 'Personne n''avait pris le véhicule à ce moment'::text;
  end if;
  if prec.id is not null and p_quand - prec.quand < interval '24 hours'
      and (p_km is null or prec.km is null or p_km - prec.km < 150) then
    w := w || 'Deux pleins en moins de 24 h et 150 km'::text;
  end if;
  if prec.km is not null and p_km > prec.km + 50 then
    conso := p_litres * 100 / (p_km - prec.km);
    select count(*), sum(litres) * 100 / nullif(sum(ecart), 0) into n, moyenne from (
      select litres, km - lag(km) over (order by quand) as ecart from carbu.tickets
      where vehicule_id = v.id and annule_le is null and km is not null and quand < p_quand
    ) t where ecart > 50;
    if n >= 3 and conso > moyenne * 1.4 then
      w := w || format('Consommation élevée : %s %s/100 km au lieu de %s',
        replace(round(conso, 1)::text, '.', ','), case when v.carburant = 'Électrique' then 'kWh' else 'L' end, replace(round(moyenne, 1)::text, '.', ','));
    end if;
  end if;

  insert into carbu.tickets (structure_id, vehicule_id, membre_id, quand, station, carburant, litres, montant, km, tva_pct, a_verifier)
    values (v.structure_id, v.id, moi.id, p_quand, left(trim(coalesce(p_station, '')), 120), p_carburant, p_litres, p_montant, p_km, v.tva_pct, w)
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

-- Tout ce que la personne connectée a le droit de voir, et rien d'autre.
create or replace function public.pro_tableau(p_structure uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  moi carbu.membres := carbu.moi(p_structure);
  equipe boolean := carbu.peut(moi, 'equipe'); trajets boolean := carbu.peut(moi, 'trajets');
  entretien boolean := carbu.peut(moi, 'entretien'); compta boolean := carbu.peut(moi, 'comptabilite');
begin
  return jsonb_build_object(
    'structure', (select jsonb_build_object('id', id, 'nom', nom, 'secteur', secteur) from carbu.structures where id = p_structure),
    'moi', jsonb_build_object('id', moi.id, 'nom', moi.nom, 'role', moi.role, 'domicile', moi.retour_domicile,
      'permissions', case when moi.role = 'patron' then array['equipe','trajets','entretien','comptabilite'] else moi.permissions end),
    'vehicules', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', v.id, 'plaque', v.plaque, 'nom', v.nom, 'type', v.type, 'carburant', v.carburant, 'reservoir', v.reservoir,
        'hauteur', v.hauteur_m, 'tva', v.tva_pct, 'km', v.km,
        'trajet', case when a.id is null then null when trajets or a.membre_id = moi.id then jsonb_build_object(
          'id', a.id, 'membre', a.membre_id, 'nom', m.nom, 'debut', a.debut, 'pause', a.en_pause, 'km', a.km_debut,
          'demande', a.demande_le, 'motif', a.demande_motif)
          else jsonb_build_object('membre', null) end) order by v.nom, v.plaque), '[]')
      from carbu.vehicules v
      left join carbu.attributions a on a.vehicule_id = v.id and a.fin is null
      left join carbu.membres m on m.id = a.membre_id
      where v.structure_id = p_structure and v.actif),
    'depots', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'adresse', adresse, 'lat', lat, 'lng', lng, 'rayon', rayon_m) order by nom), '[]')
      from carbu.depots where structure_id = p_structure and actif and equipe),
    'membres', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'role', role, 'domicile', retour_domicile,
        'permissions', permissions, 'inscrit', user_id is not null,
        'code', case when equipe and user_id is null and code_expire > now() then code end) order by nom), '[]')
      from carbu.membres where structure_id = p_structure and actif and (equipe or trajets or entretien)),
    'messages', (select coalesce(jsonb_agg(x.j order by x.cree_le desc), '[]') from (
      select g.cree_le, jsonb_build_object('id', g.id, 'type', g.type, 'de', d.nom, 'a', r.nom, 'pour_moi', g.a_membre = moi.id,
          'de_moi', g.de_membre = moi.id, 'vehicule', g.vehicule_id, 'plaque', v.plaque, 'texte', g.texte, 'quand', g.cree_le, 'lu', g.lu_le, 'regle', g.regle_le) as j
      from carbu.messages g join carbu.membres d on d.id = g.de_membre
      left join carbu.membres r on r.id = g.a_membre left join carbu.vehicules v on v.id = g.vehicule_id
      where g.structure_id = p_structure and (g.a_membre = moi.id or g.de_membre = moi.id
        or (g.type = 'probleme' and (entretien or trajets)) or (g.type = 'consigne' and trajets))
      order by g.cree_le desc limit 60) x),
    'entretiens', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'vehicule', e.vehicule_id, 'libelle', e.libelle, 'km', e.km, 'le', e.le)), '[]')
      from carbu.entretiens e join carbu.vehicules v on v.id = e.vehicule_id and v.actif
      where e.structure_id = p_structure and e.fait_le is null and entretien),
    'tickets', (select coalesce(jsonb_agg(x.j order by x.quand desc), '[]') from (
      select t.quand, jsonb_build_object('id', t.id, 'quand', t.quand, 'plaque', v.plaque, 'nom', m.nom, 'station', t.station, 'carburant', t.carburant,
          'litres', t.litres, 'montant', t.montant, 'km', t.km, 'tva_pct', t.tva_pct,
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
  update carbu.membres set actif = false where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

-- Efface trajets, historique et messages de plus de 12 mois. Les tickets restent, pour la comptabilité.
create or replace function carbu.purger() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('carbu.purge', 'oui', true);
  delete from carbu.attributions where fin < now() - interval '12 months';
  delete from carbu.messages where cree_le < now() - interval '12 months';
  delete from carbu.ticket_photos where cree_le < now() - interval '13 months';
  perform set_config('carbu.purge', '', true);
end $$;

-- Chaque prise de véhicule déclenche le ménage, environ une fois sur cinquante.
create or replace function carbu.purge_occasionnelle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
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
    or (p_devise = 'EUR' and p_prix not between 0.4 and 4)) then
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

/* ------------------------------ Droits d'appel ------------------------------ */

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'carbu' or (n.nspname = 'public' and (p.proname like 'pro\_%' or p.proname like 'fx\_%')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then
      execute format('grant execute on function %s to authenticated', f.sig);
      if f.proname in ('pro_voir_invitation', 'fx_signaler', 'fx_lire') then execute format('grant execute on function %s to anon', f.sig); end if;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
