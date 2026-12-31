import React, { useState } from 'react';
import { Aula } from '../types';
import { 
  ChevronDown, 
  ChevronUp, 
  Sparkles, 
  Check, 
  Edit3, 
  Plus, 
  BookOpen
} from 'lucide-react';

interface TopicosAulaVisualizadorProps {
  aula: Aula;
  materiaId?: string;
  variante?: 'compacta' | 'timeline' | 'completa';
  permitirConclusao?: boolean;
  onToggleTopico?: (topicoId: string) => void;
  onEditarTopicos?: () => void;
  destaqueDourado?: boolean;
  abertoPadrao?: boolean;
}

export default function TopicosAulaVisualizador({
  aula,
  variante = 'timeline',
  permitirConclusao = false,
  onToggleTopico,
  onEditarTopicos,
  destaqueDourado = false,
  abertoPadrao = false
}: TopicosAulaVisualizadorProps) {
  const [aberto, setAberto] = useState<boolean>(abertoPadrao);
  const topicos = aula.topicos || [];
  const temTopicos = topicos.length > 0;
  const concluidosCount = topicos.filter(t => t.concluido).length;
  const pctConcluido = temTopicos ? Math.round((concluidosCount / topicos.length) * 100) : 0;

  if (!temTopicos) {
    if (!onEditarTopicos && variante === 'compacta') return null;

    return (
      <div className="pt-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
        <span className="flex items-center gap-1 italic">
          <BookOpen size={11} className="text-slate-500" />
          Sem subtópicos indexados
        </span>
        {onEditarTopicos && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditarTopicos();
            }}
            className="inline-flex items-center gap-1 text-[10px] text-[#C5A059] hover:underline cursor-pointer font-mono"
          >
            <Plus size={10} /> Cadastrar Tópicos
          </button>
        )}
      </div>
    );
  }

  return (
    <div 
      className={`pt-1.5 space-y-1.5 w-full min-w-0 ${
        destaqueDourado ? 'border-t border-[#C5A059]/25' : 'border-t border-[#1E293B]/40'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Barra de Acordeão com Indicador de Tópicos e Progresso */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs w-full min-w-0">
        <button
          type="button"
          onClick={() => setAberto(prev => !prev)}
          className={`min-h-[36px] py-1 inline-flex items-center gap-1.5 font-semibold transition-colors cursor-pointer text-left touch-manipulation active:scale-98 min-w-0 ${
            destaqueDourado 
              ? 'text-[#C5A059] hover:text-[#d6b26a]' 
              : 'text-slate-300 hover:text-white'
          }`}
        >
          {aberto ? <ChevronUp size={14} className="shrink-0" /> : <ChevronDown size={14} className="shrink-0" />}
          <span className="text-xs font-mono truncate">
            {topicos.length} {topicos.length === 1 ? 'tópico' : 'tópicos'} ({concluidosCount}/{topicos.length})
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Micro-barra de progresso */}
          <div className="hidden sm:flex items-center gap-1.5">
            <div className="w-10 xl:w-12 bg-[#1E293B] h-1.5 rounded-full overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-300 ${
                  pctConcluido === 100 ? 'bg-emerald-400' : 'bg-[#C5A059]'
                }`}
                style={{ width: `${pctConcluido}%` }}
              />
            </div>
            <span className="text-[10px] font-mono text-slate-400">{pctConcluido}%</span>
          </div>

          {onEditarTopicos && (
            <button
              type="button"
              onClick={onEditarTopicos}
              className="inline-flex items-center justify-center gap-1 min-h-[34px] min-w-[34px] px-2.5 py-1 text-xs text-slate-300 hover:text-[#C5A059] bg-[#1E293B]/80 hover:bg-[#1E293B] rounded-lg border border-[#2D3748] transition-all cursor-pointer font-sans touch-manipulation active:scale-95"
              title="Editar índices e tópicos"
            >
              <Edit3 size={12} />
              <span className="hidden sm:inline">Editar</span>
            </button>
          )}
        </div>
      </div>

      {/* Gaveta Aberta com Lista de Tópicos */}
      {aberto && (
        <div 
          className={`rounded-lg p-2 sm:p-2.5 space-y-1.5 border animate-fade-in w-full min-w-0 ${
            destaqueDourado 
              ? 'bg-[#08090C] border-[#C5A059]/30' 
              : 'bg-[#08090C]/90 border-[#1E293B]'
          } max-h-[220px] overflow-y-auto`}
        >
          <div className="flex items-center justify-between pb-1 border-b border-[#1E293B]/60 text-[9px] font-mono uppercase text-[#64748B]">
            <span className="flex items-center gap-1 text-[#C5A059]">
              <Sparkles size={10} /> Subtópicos da Aula
            </span>
            <span>{permitirConclusao ? 'Marcar Leitura' : 'Status'}</span>
          </div>

          <div className="divide-y divide-[#1E293B]/30">
            {topicos.map(topico => {
              const estaConcluido = !!topico.concluido;

              return (
                <div 
                  key={topico.id}
                  className="py-1.5 flex items-start justify-between gap-2 text-xs"
                >
                  <label className={`flex items-start gap-2 flex-1 min-w-0 ${permitirConclusao && onToggleTopico ? 'cursor-pointer' : ''}`}>
                    {permitirConclusao && onToggleTopico ? (
                      <input
                        type="checkbox"
                        checked={estaConcluido}
                        onChange={() => onToggleTopico(topico.id)}
                        className="w-5 h-5 sm:w-4 sm:h-4 mt-0.5 rounded bg-[#0C0E12] border-[#2D3748] text-[#C5A059] accent-[#C5A059] cursor-pointer shrink-0 touch-manipulation"
                        title="Marcar leitura deste subtópico"
                      />
                    ) : (
                      <span className={`w-3.5 h-3.5 mt-0.5 rounded flex items-center justify-center shrink-0 ${
                        estaConcluido ? 'text-emerald-400' : 'text-slate-600'
                      }`}>
                        {estaConcluido ? <Check size={11} /> : '○'}
                      </span>
                    )}

                    <div className="flex-1 min-w-0">
                      <span className={`text-[11px] leading-snug block ${
                        estaConcluido ? 'line-through text-slate-500' : 'text-slate-200'
                      }`}>
                        <span className="font-mono text-slate-500 mr-1 text-[10px]">{topico.ordem}.</span>
                        {topico.titulo}
                      </span>

                      {topico.tags && topico.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {topico.tags.map((t, idx) => (
                            <span 
                              key={idx}
                              className="text-[8px] font-mono bg-[#1E293B]/70 text-[#C5A059] px-1 py-0.2 rounded"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </label>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {((topico.questoesResolvidas || 0) > 0 || (topico.questoesAcertadas || 0) + (topico.questoesErradas || 0) > 0) && (() => {
                      const ac = Math.max(0, topico.questoesAcertadas || 0);
                      const er = Math.max(0, topico.questoesErradas || 0);
                      const res = Math.max(topico.questoesResolvidas || 0, ac + er);
                      const pct = res > 0 ? Math.round((ac / res) * 100) : 0;
                      return (
                        <span className="text-[9px] font-mono bg-[#0F172A] border border-[#1E293B] px-1.5 py-0.5 rounded text-slate-300">
                          {res}Q (<span className="text-emerald-400">+{ac}</span>/<span className="text-rose-400">-{er}</span> · {pct}%)
                        </span>
                      );
                    })()}
                    {(topico.paginaInicio !== undefined || topico.paginaFim !== undefined) && (
                      <span className="text-[9px] font-mono text-slate-400 bg-[#1E293B] px-1.5 py-0.5 rounded shrink-0">
                        p. {topico.paginaInicio ?? '?'}{topico.paginaFim !== undefined ? `-${topico.paginaFim}` : ''}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
