import React, { useEffect, useState } from 'react';
import { Check, Loader2, Save } from 'lucide-react';
import { Loading, Panel, inputClass, primaryButton, useStudyErrors } from './mentorUi';
import { studyApi } from './studyApi';

/**
 * Meu perfil para o mentor: a única fonte que ele usa sobre a minha experiência.
 * O que não estiver aqui ele não inventa; por isso os números precisam ser os
 * que eu sustento numa entrevista, sempre os mesmos.
 */
export const ProfilePanel: React.FC = () => {
  const toMessage = useStudyErrors();
  const [text, setText] = useState<string | null>(null);
  const [saved, setSaved] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    studyApi
      .profile()
      .then((p) => {
        setText(p.text);
        setSaved(p.text);
        setUpdatedAt(p.updatedAt);
      })
      .catch((err) => setError(toMessage(err)));
  }, [toMessage]);

  const save = async () => {
    if (text === null) return;
    setBusy(true);
    setError(null);
    try {
      const p = await studyApi.saveProfile(text);
      setSaved(p.text);
      setUpdatedAt(p.updatedAt);
    } catch (err) {
      setError(toMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const dirty = text !== null && text !== saved;

  return (
    <Panel
      title="Meu perfil"
      subtitle="O mentor só usa o que está aqui sobre a sua experiência e não inventa nada. Escreva fatos e números que você sustenta em qualquer entrevista, sempre os mesmos."
    >
      {text === null && !error && <Loading />}
      {text !== null && (
        <div className="space-y-3">
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">
            <li>Trajetória em poucas linhas e o objetivo de carreira.</li>
            <li>Cada case com situação, o que você fez, a tecnologia usada e o resultado com número.</li>
            <li>O que existe no portfólio e o que você construiu sozinho.</li>
            <li>O que você ainda não domina, para o mentor tratar como lacuna.</li>
          </ul>
          <label htmlFor="mentor-profile" className="sr-only">
            Perfil
          </label>
          <textarea id="mentor-profile" value={text} onChange={(e) => setText(e.target.value)} rows={22} className={`${inputClass} font-mono text-[13px] leading-relaxed`} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void save()} disabled={busy || !dirty} className={primaryButton}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Salvar perfil
            </button>
            {!dirty && updatedAt && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Salvo em {new Date(updatedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}
              </span>
            )}
            {dirty && <span className="text-xs text-amber-700">Alterações não salvas</span>}
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
    </Panel>
  );
};
