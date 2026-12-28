-- Extend the existing allowlists in place. Keep progress keys and cached audio.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog, hunarloop;

alter table hunarloop.profiles
  drop constraint profile_path,
  add constraint profile_path check (
    (skill is null and language is null) or
    (skill is not null and language is not null and (
      (skill='dsa' and language in ('c','cpp','java','python'))
      or (skill='aiml' and language='python')
      or (skill='communication' and language='en')
      or (skill='sales' and language in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml','pa','od'))
    ))
  );

alter table hunarloop.lesson_progress
  drop constraint lesson_progress_check1,
  add constraint lesson_progress_check1 check (
    (skill='dsa' and language in ('c','cpp','java','python'))
    or (skill='aiml' and language='python')
    or (skill='communication' and language='en')
    or (skill='sales' and language in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml','pa','od'))
  );

alter table hunarloop.tickets
  drop constraint tickets_locale_check,
  add constraint tickets_locale_check check (locale in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml','pa','od'));
alter table hunarloop.podcast_lines
  drop constraint podcast_lines_locale_check,
  add constraint podcast_lines_locale_check check (locale in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml','pa','od'));
alter table hunarloop.evaluation_attempts
  drop constraint evaluation_attempts_locale_check,
  add constraint evaluation_attempts_locale_check check (locale in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml','pa','od'));

-- The independent English-only Communication constraint remains in force.
alter table hunarloop.roleplay_sessions
  drop constraint roleplay_sessions_locale_check,
  add constraint roleplay_sessions_locale_check check (locale in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml','pa','od')),
  drop constraint roleplay_sessions_check1,
  add constraint roleplay_sessions_check1 check (
    (lesson is not null and interview_track is null and skill in ('communication','sales'))
    or (lesson is null and interview_track is not null and (
      (skill='dsa' and interview_track in ('c','cpp','java','python'))
      or (skill='aiml' and interview_track='python')
      or (skill='communication' and interview_track='en')
      or (skill='sales' and interview_track in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml','pa','od'))
    ))
  );
commit;
