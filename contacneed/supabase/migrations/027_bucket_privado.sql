-- Audios clínicos y adjuntos privados del chat.
-- El bucket no es público: solo el service role firma URLs de corta duración.

insert into storage.buckets (id, name, public, file_size_limit)
values ('contacneed-privado', 'contacneed-privado', false, 20971520)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit;
