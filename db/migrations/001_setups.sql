-- Setups salvos. O link /s/<slug> é permanente e o setup não muda depois de criado.
-- As regras completas ficam no app (src/lib/setups); os CHECK são a última barreira.
create table if not exists setups (
  slug        text        primary key,
  titulo      text,
  cena        jsonb       not null,
  versao_cena integer     not null generated always as ((cena ->> 'versao')::integer) stored,
  criado_em   timestamptz not null default now(),
  constraint setups_slug_formato check (slug ~ '^[0-9A-Za-z]{10}$'),
  constraint setups_titulo_tamanho check (char_length(titulo) between 1 and 60),
  -- O app limita a cena a 16 KB em JSON compacto; o texto do jsonb tem espaços a mais, então a folga é o dobro.
  constraint setups_cena_tamanho check (octet_length(cena::text) <= 32768)
);

-- A imagem da cena para a prévia do link: JPEG de 720 × 630, conferido pelo app antes de gravar.
create table if not exists setup_imagens (
  slug      text        primary key references setups (slug) on delete cascade,
  jpeg      bytea       not null,
  criado_em timestamptz not null default now(),
  constraint setup_imagens_tamanho check (octet_length(jpeg) between 1 and 307200)
);
