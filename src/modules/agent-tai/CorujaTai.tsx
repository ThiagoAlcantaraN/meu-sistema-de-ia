import React from 'react';

interface CorujaTaiProps {
  tamanho?: number;
  /** Fecha os olhos por um instante. */
  piscando?: boolean;
  /** Abre o bico (janela aberta ou IA processando). */
  falando?: boolean;
}

/**
 * A coruja da TAI, desenhada em SVG (escala sem perder qualidade).
 * Mesmo desenho da assistente Zetsu do GSI-Flow.
 */
export const CorujaTai: React.FC<CorujaTaiProps> = ({ tamanho = 64, piscando = false, falando = false }) => (
  <svg width={tamanho} height={tamanho} viewBox="0 0 120 120" role="img" aria-label="Coruja TAI">
    <defs>
      <linearGradient id="tai-corpo" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#3b6fd8" />
        <stop offset="100%" stopColor="#1e3f8f" />
      </linearGradient>
      <linearGradient id="tai-barriga" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#e8f0ff" />
        <stop offset="100%" stopColor="#c9dafb" />
      </linearGradient>
    </defs>
    {/* sombra */}
    <ellipse cx="60" cy="112" rx="30" ry="5" fill="#000" opacity="0.15" />
    {/* tufos das orelhas */}
    <path d="M26 30 L20 8 L42 22 Z" fill="#1e3f8f" />
    <path d="M94 30 L100 8 L78 22 Z" fill="#1e3f8f" />
    {/* corpo */}
    <ellipse cx="60" cy="64" rx="40" ry="44" fill="url(#tai-corpo)" />
    {/* barriga com penas */}
    <ellipse cx="60" cy="78" rx="24" ry="26" fill="url(#tai-barriga)" />
    <path
      d="M48 76 q4 4 8 0 M58 76 q4 4 8 0 M52 86 q4 4 8 0 M62 86 q4 4 8 0 M56 96 q4 4 8 0"
      stroke="#9fb7e8"
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
    />
    {/* asas */}
    <path d="M22 62 q-6 22 10 36 q2 -18 -2 -34 Z" fill="#244a9e" />
    <path d="M98 62 q6 22 -10 36 q-2 -18 2 -34 Z" fill="#244a9e" />
    {/* disco facial */}
    <circle cx="44" cy="46" r="17" fill="#fff" />
    <circle cx="76" cy="46" r="17" fill="#fff" />
    {/* olhos */}
    {piscando ? (
      <>
        <path d="M34 47 q10 6 20 0" stroke="#10233f" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M66 47 q10 6 20 0" stroke="#10233f" strokeWidth="3" fill="none" strokeLinecap="round" />
      </>
    ) : (
      <>
        <circle cx="45" cy="47" r="9" fill="#10233f" />
        <circle cx="75" cy="47" r="9" fill="#10233f" />
        <circle cx="48" cy="44" r="3" fill="#fff" />
        <circle cx="78" cy="44" r="3" fill="#fff" />
        {/* brilho "IA" nos olhos */}
        <circle cx="42" cy="50" r="1.4" fill="#5eead4" />
        <circle cx="72" cy="50" r="1.4" fill="#5eead4" />
      </>
    )}
    {/* bico */}
    {falando ? (
      <>
        <path d="M54 58 L66 58 L60 66 Z" fill="#f5a524" />
        <path d="M55 64 L65 64 L60 70 Z" fill="#d98a10" />
      </>
    ) : (
      <path d="M53 57 L67 57 L60 69 Z" fill="#f5a524" />
    )}
    {/* pés */}
    <path
      d="M48 106 q-3 4 0 6 M52 106 q0 5 0 6 M56 106 q3 4 0 6"
      stroke="#f5a524"
      strokeWidth="3"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M64 106 q-3 4 0 6 M68 106 q0 5 0 6 M72 106 q3 4 0 6"
      stroke="#f5a524"
      strokeWidth="3"
      fill="none"
      strokeLinecap="round"
    />
  </svg>
);
