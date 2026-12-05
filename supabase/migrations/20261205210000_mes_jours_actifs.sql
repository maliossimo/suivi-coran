-- =====================================================================
--  Rétention : l'élève lit SES propres jours d'activité (lectures, écoutes, récitations)
--  pour sa série de jours et son récap. Aucune politique n'est élargie : la table
--  reste lisible par l'admin seul, cette fonction ne rend que les lignes de l'appelant.
-- =====================================================================

create or replace function public.mes_jours_actifs(p_depuis date)
returns table (jour date, quoi text, nombre integer)
language sql stable security definer set search_path = public as $$
  select u.jour, u.quoi, sum(u.nombre)::integer
  from usages_coran u
  where u.personne_id = auth.uid() and u.jour >= p_depuis
  group by u.jour, u.quoi
$$;
revoke all on function public.mes_jours_actifs(date) from public, anon;
grant execute on function public.mes_jours_actifs(date) to authenticated;
