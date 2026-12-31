import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookMarked, AlertTriangle, CheckSquare, Square, ChevronRight, Info } from 'lucide-react';
import { Materia } from '../types';
import {
  GUIA_SECOES,
  GUIA_META,
  GUIA_CHECKLIST_STORAGE_KEY,
  FAIXAS_DESEMPENHO,
  BlocoGuia
} from '../content/guiaEstudosData';

interface GuiaEstudosProps {
  onVoltar: () => void;
  materias: Materia[];
}

function carregarChecklist(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(GUIA_CHECKLIST_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function formatarPct(v: number): string {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: v % 1 === 0 ? 0 : 1, maximumFractionDigits: 2 }) + '%';
}

export default function GuiaEstudos({ onVoltar, materias }: GuiaEstudosProps) {
  const [checklist, setChecklist] = useState<Record<string, boolean>>(carregarChecklist);
  const [secaoAtiva, setSecaoAtiva] = useState<string>(GUIA_SECOES[0].id);

  useEffect(() => {
    try {
      localStorage.setItem(GUIA_CHECKLIST_STORAGE_KEY, JSON.stringify(checklist));
    } catch {
      /* armazenamento indisponível: ignora */
    }
  }, [checklist]);

  useEffect(() => {
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }, []);

  // Observador de interseção para destacar dinamicamente a seção ativa no índice durante a leitura
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find(e => e.isIntersecting);
        if (visible) {
          const id = visible.target.id.replace('guia-secao-', '');
          if (id) setSecaoAtiva(id);
        }
      },
      { rootMargin: '-15% 0px -65% 0px', threshold: 0 }
    );

    GUIA_SECOES.forEach(s => {
      const el = document.getElementById(`guia-secao-${s.id}`);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  // Desempenho real do usuário por matéria (somente leitura)
  const desempenhoMaterias = useMemo(() => {
    return materias
      .map(m => {
        const resolvidas = m.aulas.reduce((acc, a) => acc + (a.questoesResolvidas || 0), 0);
        const acertos = m.aulas.reduce((acc, a) => acc + (a.questoesAcertadas || 0), 0);
        const pct = resolvidas > 0 ? (acertos / resolvidas) * 100 : null;
        return { id: m.id, nome: m.nome, sigla: m.sigla, cor: m.cor, resolvidas, pct };
      })
      .filter(d => d.resolvidas > 0)
      .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));
  }, [materias]);

  const irParaSecao = (id: string) => {
    setSecaoAtiva(id);
    const el = document.getElementById(`guia-secao-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const toggleItem = (id: string) => {
    setChecklist(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const renderFaixas = () => {
    if (desempenhoMaterias.length === 0) {
      return (
        <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-3 text-[11px] text-[#64748B] flex items-center gap-2">
          <Info size={12} className="text-[#C5A059] shrink-0" />
          Sua situação: registre questões no ciclo para ver o seu acerto por matéria classificado nas faixas do guia.
        </div>
      );
    }
    return (
      <div className="bg-[#0C0E12] border border-[#C5A059]/30 rounded p-3 sm:p-4">
        <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#C5A059] mb-3">
          Sua situação atual (acerto acumulado por matéria)
        </p>
        <div className="space-y-2">
          {desempenhoMaterias.map(d => {
            const pct = d.pct ?? 0;
            const faixa =
              pct < FAIXAS_DESEMPENHO.critico
                ? { rotulo: 'Crítico', cls: 'bg-red-500/15 text-red-400 border-red-500/30', bar: 'bg-red-500' }
                : pct <= FAIXAS_DESEMPENHO.excelencia
                  ? { rotulo: 'Intermediário', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30', bar: 'bg-amber-500' }
                  : { rotulo: 'Excelência', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', bar: 'bg-emerald-500' };
            return (
              <div key={d.id} className="flex items-center gap-2 text-[11px]">
                <span className="w-10 font-mono font-bold text-white shrink-0">{d.sigla}</span>
                <div className="flex-1 bg-[#1E293B] h-2 rounded-full overflow-hidden min-w-0">
                  <div className={`${faixa.bar} h-full rounded-full`} style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <span className="w-14 text-right font-mono text-[#CBD5E1] shrink-0">{formatarPct(Number(pct.toFixed(1)))}</span>
                <span className={`hidden sm:inline-block w-24 text-center text-[9px] font-bold uppercase tracking-wider border rounded px-1.5 py-0.5 shrink-0 ${faixa.cls}`}>
                  {faixa.rotulo}
                </span>
                <span className="hidden md:inline w-16 text-right text-[9px] text-[#64748B] font-mono shrink-0">{d.resolvidas} q.</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderBloco = (bloco: BlocoGuia, idx: number) => {
    switch (bloco.tipo) {
      case 'kpis':
        return (
          <div key={idx} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {bloco.itens.map((k, i) => (
              <div key={i} className="bg-[#0C0E12] border border-[#1E293B] rounded p-3">
                <div className="text-lg sm:text-xl font-display font-bold text-[#C5A059] leading-tight">{k.valor}</div>
                <div className="text-[10px] text-[#94A3B8] mt-1 leading-snug">{k.rotulo}</div>
              </div>
            ))}
          </div>
        );
      case 'tabela':
        return (
          <div key={idx}>
            {bloco.titulo && <h4 className="text-xs font-bold text-white mb-2">{bloco.titulo}</h4>}
            <div className="overflow-x-auto border border-[#1E293B] rounded">
              <table className="w-full text-[11px] min-w-[480px]">
                <thead className="bg-[#0C0E12]">
                  <tr>
                    {bloco.colunas.map((c, i) => (
                      <th key={i} className="text-left px-3 py-2 font-mono font-bold uppercase tracking-wider text-[9px] text-[#C5A059] border-b border-[#1E293B]">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bloco.linhas.map((l, i) => (
                    <tr key={i} className="border-b border-[#1E293B] last:border-0 hover:bg-[#1E293B]/30">
                      {l.map((cel, j) => (
                        <td key={j} className={`px-3 py-2 align-top leading-relaxed ${j === 0 ? 'font-semibold text-white whitespace-nowrap' : 'text-[#CBD5E1]'}`}>{cel}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      case 'barras': {
        const max = Math.max(...bloco.itens.map(b => b.valor), 1);
        return (
          <div key={idx} className="bg-[#0C0E12] border border-[#1E293B] rounded p-3 sm:p-4">
            <h4 className="text-xs font-bold text-white">{bloco.titulo}</h4>
            {bloco.subtitulo && <p className="text-[10px] text-[#64748B] mt-0.5">{bloco.subtitulo}</p>}
            <div className="space-y-2 mt-3">
              {bloco.itens.map((b, i) => (
                <div key={i}>
                  <div className="flex justify-between gap-2 text-[11px]">
                    <span className="text-[#CBD5E1] min-w-0">{b.rotulo}</span>
                    <span className="font-mono font-bold text-[#C5A059] shrink-0">{formatarPct(b.valor)}</span>
                  </div>
                  <div className="w-full bg-[#1E293B] h-1.5 rounded-full mt-1 overflow-hidden">
                    <div className="bg-gradient-to-r from-[#C5A059] to-amber-300 h-full rounded-full" style={{ width: `${(b.valor / max) * 100}%` }} />
                  </div>
                  {b.nota && <p className="text-[9px] text-[#64748B] mt-0.5">{b.nota}</p>}
                </div>
              ))}
            </div>
          </div>
        );
      }
      case 'lista':
        return (
          <div key={idx}>
            {bloco.titulo && <h4 className="text-xs font-bold text-white mb-2">{bloco.titulo}</h4>}
            <ul className="space-y-1.5">
              {bloco.itens.map((it, i) => (
                <li key={i} className="flex gap-2 text-[12px] text-[#CBD5E1] leading-relaxed">
                  <ChevronRight size={12} className="text-[#C5A059] mt-1 shrink-0" />
                  <span>{it}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      case 'fluxo':
        return (
          <div key={idx}>
            {bloco.titulo && <h4 className="text-xs font-bold text-white mb-2">{bloco.titulo}</h4>}
            <div className={`grid gap-2 grid-cols-1 ${bloco.etapas.length >= 4 ? 'sm:grid-cols-2 lg:grid-cols-3' : bloco.etapas.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
              {bloco.etapas.map((e, i) => (
                <div key={i} className="bg-[#0C0E12] border border-[#1E293B] rounded p-3 relative">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#C5A059]/20 border border-[#C5A059]/40 text-[#C5A059] text-[10px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                    <span className="text-[11px] font-bold text-white">{e.titulo}</span>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-1.5 leading-relaxed">{e.descricao}</p>
                </div>
              ))}
            </div>
          </div>
        );
      case 'aviso':
        return (
          <div key={idx} className="flex gap-2 items-start text-[11px] text-[#94A3B8] bg-[#1E293B]/40 border border-[#1E293B] rounded px-3 py-2">
            <AlertTriangle size={12} className="text-amber-500 mt-0.5 shrink-0" />
            <span>{bloco.texto}</span>
          </div>
        );
      case 'destaque':
        return (
          <div key={idx} className="border-l-2 border-[#C5A059] bg-[#C5A059]/5 rounded-r px-3 py-2.5">
            <p className="text-[11px] font-bold text-[#C5A059]">{bloco.titulo}</p>
            <p className="text-[12px] text-[#CBD5E1] mt-1 leading-relaxed">{bloco.texto}</p>
          </div>
        );
      case 'checklist': {
        const feitos = bloco.itens.filter(i => checklist[i.id]).length;
        const pct = Math.round((feitos / bloco.itens.length) * 100);
        return (
          <div key={idx} className="bg-[#0C0E12] border border-[#1E293B] rounded p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-white">{bloco.fase}</h4>
              <span className="text-[10px] font-mono text-[#C5A059] shrink-0">{feitos}/{bloco.itens.length}</span>
            </div>
            <div className="w-full bg-[#1E293B] h-1 rounded-full mt-2 overflow-hidden">
              <div className="bg-emerald-500 h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-3 space-y-1">
              {bloco.itens.map(it => {
                const marcado = !!checklist[it.id];
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => toggleItem(it.id)}
                    className="w-full flex gap-2 items-start text-left px-2 py-1.5 rounded hover:bg-[#1E293B]/50 transition-colors cursor-pointer touch-manipulation"
                  >
                    {marcado
                      ? <CheckSquare size={14} className="text-emerald-500 mt-0.5 shrink-0" />
                      : <Square size={14} className="text-[#475569] mt-0.5 shrink-0" />}
                    <span className={`text-[12px] leading-relaxed ${marcado ? 'text-[#64748B] line-through' : 'text-[#CBD5E1]'}`}>{it.texto}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }
      case 'faixasDesempenho':
        return <div key={idx}>{renderFaixas()}</div>;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6 animate-editorial-node" id="guia-estudos-root">
      {/* Cabeçalho */}
      <div className="bg-[#0F172A] border border-[#1E293B] p-4 sm:p-6 rounded">
        <button
          onClick={onVoltar}
          className="text-xs text-[#C5A059] hover:text-white font-mono flex items-center gap-1.5 cursor-pointer mb-3 py-2 px-2.5 -ml-2 rounded-lg hover:bg-[#1E293B]/70 transition-all min-h-[40px] touch-manipulation active:scale-95"
          id="guia-voltar-painel"
        >
          <ArrowLeft size={14} /> Voltar ao Painel
        </button>
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-[#1E293B] text-[#C5A059] border border-[#C5A059]/30 rounded shrink-0">
            <BookMarked size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-display font-medium text-white tracking-tight">{GUIA_META.titulo}</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">{GUIA_META.subtitulo}</p>
            <p className="text-[10px] text-[#64748B] font-mono mt-1">{GUIA_META.fonte}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Índice */}
        <nav className="lg:w-64 shrink-0" aria-label="Índice do guia">
          <div className="lg:sticky lg:top-4 flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0 -mx-1 px-1">
            {GUIA_SECOES.map(s => (
              <button
                key={s.id}
                onClick={() => irParaSecao(s.id)}
                className={`text-left shrink-0 lg:shrink px-3 py-2 rounded border text-[11px] transition-colors cursor-pointer whitespace-nowrap lg:whitespace-normal ${secaoAtiva === s.id ? 'border-[#C5A059]/50 bg-[#C5A059]/10 text-[#C5A059]' : 'border-[#1E293B] bg-[#0F172A] text-[#94A3B8] hover:text-[#C5A059]'}`}
              >
                <span className="font-mono font-bold mr-1.5">{String(s.numero).padStart(2, '0')}</span>
                {s.titulo}
              </button>
            ))}
          </div>
        </nav>

        {/* Seções */}
        <div className="flex-1 min-w-0 space-y-6">
          {GUIA_SECOES.map(s => (
            <section
              key={s.id}
              id={`guia-secao-${s.id}`}
              className="bg-[#0F172A] border border-[#1E293B] rounded p-4 sm:p-6 scroll-mt-6 sm:scroll-mt-8"
            >
              <div className="mb-4">
                <span className="text-[10px] font-mono font-bold text-[#C5A059] tracking-widest">MÓDULO {String(s.numero).padStart(2, '0')}</span>
                <h3 className="text-base sm:text-lg font-display font-medium text-white mt-0.5">{s.titulo}</h3>
                <p className="text-[11px] text-[#64748B] mt-1">{s.resumo}</p>
              </div>
              <div className="space-y-4">{s.blocos.map((b, i) => renderBloco(b, i))}</div>
            </section>
          ))}

          <button
            onClick={onVoltar}
            className="w-full text-[11px] text-[#C5A059] hover:text-white font-mono flex items-center justify-center gap-1 cursor-pointer py-3 border border-[#1E293B] rounded bg-[#0F172A]"
          >
            <ArrowLeft size={12} /> Voltar ao Painel
          </button>
        </div>
      </div>
    </div>
  );
}
