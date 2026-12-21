-- Famille de pièces (regroupement libre : AQUARIUS, PALETTISEUR, Roulements…), reprise des anciens logiciels.
alter table parts add column if not exists family text;
create index if not exists parts_family on parts (lower(family));
