import React, { useState } from 'react';
import { Materia, Simulado } from '../types';
import { Award, PlusCircle, Check, Trash2, Calendar, Target, AlertTriangle, ChevronDown, ChevronUp, Star } from 'lucide-react';

import { isMateriaP1, avaliarCorteTCU } from '../utils/metricasConsolidadas';
import { getHojeBrasiliaStr } from '../utils/dateUtils';
import { casarMateriaLog } from '../utils/historicoMerger';
export { isMateriaP1 };

interface SimuladoProps {
  materias: Materia[];
  simulados: Simulado[];
  onSalvarSimulados: (novosSimulados: Simulado[]) => void;
}

export default function SimuladosBanca({ materias, simulados, onSalvarSimulados }: SimuladoProps) {
  const [mostrarNovoForm, setMostrarNovoForm] = useState(false);
  const [expandidoId, setExpandidoId] = useState<string | null>('sim_1');

  // Segregação P1 e P2 conforme Edital TCU Oficial
  const materiasP1 = materias.filter(m => isMateriaP1(m));
  const materiasP2 = materias.filter(m => !isMateriaP1(m));

  // Form States
  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState(() => getHojeBrasiliaStr());
  const [banca, setBanca] = useState('Estratégia');
  const [tempoGastoMinutos, setTempoGastoMinutos] = useState('');
  const [observacoes, setObservacoes] = useState('');

  // Performance por matéria - Dicionário local
  const [perfMateria, setPerfMateria] = useState<{
    [materiaId: string]: { questoes: number; acertos: number }
  }>({});

  const subtotalP1 = materiasP1.reduce((acc, m) => {
    const p = perfMateria[m.id] || { questoes: 0, acertos: 0 };
    return { q: acc.q + (p.questoes || 0), a: acc.a + (p.acertos || 0) };
  }, { q: 0, a: 0 });

  const subtotalP2 = materiasP2.reduce((acc, m) => {
    const p = perfMateria[m.id] || { questoes: 0, acertos: 0 };
    return { q: acc.q + (p.questoes || 0), a: acc.a + (p.acertos || 0) };
  }, { q: 0, a: 0 });

  const taxaP1Form = subtotalP1.q > 0 ? Math.round((subtotalP1.a / subtotalP1.q) * 100) : 0;
  const taxaP2Form = subtotalP2.q > 0 ? Math.round((subtotalP2.a / subtotalP2.q) * 100) : 0;

  const handleMateriaChange = (materiaId: string, campo: 'questoes' | 'acertos', valor: number) => {
    setPerfMateria(prev => {
      const materiaPerf = prev[materiaId] || { questoes: 0, acertos: 0 };
      const novaPerf = { ...materiaPerf, [campo]: valor };
      
      // Validação: Acertos não podem superar total de questões
      if (campo === 'questoes' && novaPerf.acertos > valor) {
        novaPerf.acertos = valor;
      }
      if (campo === 'acertos' && valor > novaPerf.questoes) {
        novaPerf.questoes = valor; 
      }

      return {
        ...prev,
        [materiaId]: novaPerf
      };
    });
  };

  const handleExcluirSimulado = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Tem certeza de que deseja expurgar este simulado do seu histórico?")) {
      const novos = simulados.filter(s => s.id !== id);
      onSalvarSimulados(novos);
    }
  };

  const handleCadastrarSimulado = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo) {
      alert("Por favor defina o título do Simulado.");
      return;
    }

    // Calcular totais gerais baseados nas matérias inseridas
    let totalQuestoes = 0;
    let totalAcertos = 0;
    const desempenhoPorMateria: Simulado['desempenhoPorMateria'] = {};

    (Object.entries(perfMateria) as [string, { questoes: number; acertos: number }][]).forEach(([materiaId, perf]) => {
      const q = Math.max(0, Number(perf.questoes) || 0);
      const a = Math.min(q, Math.max(0, Number(perf.acertos) || 0));
      const e = Math.max(0, q - a);
      if (q > 0) {
        totalQuestoes += q;
        totalAcertos += a;
        desempenhoPorMateria[materiaId] = {
          questoes: q,
          acertos: a,
          erros: e
        };
      }
    });

    if (totalQuestoes === 0) {
      alert("Por favor insira pelo menos o desempenho de 1 matéria.");
      return;
    }

    const tempoParsed = Number(tempoGastoMinutos);
    const tempoArredondado = Number.isFinite(tempoParsed) ? Math.round(tempoParsed) : 0;
    const novo: Simulado = {
      id: `sim_${Date.now()}`,
      titulo,
      data,
      banca,
      totalQuestoes,
      questoesAcertadas: totalAcertos,
      questoesErradas: totalQuestoes - totalAcertos,
      desempenhoPorMateria,
      ...(tempoArredondado > 0 ? { tempoGastoMinutos: tempoArredondado } : {}),
      observacoes: observacoes || undefined,
      realizado: true
    };

    onSalvarSimulados([novo, ...simulados]);
    setMostrarNovoForm(false);
    setTitulo('');
    setTempoGastoMinutos('');
    setObservacoes('');
    setPerfMateria({});
    setExpandidoId(novo.id);
  };

  const toggleExpandido = (id: string) => {
    setExpandidoId(expandidoId === id ? null : id);
  };

  const renderMateriaCard = (m: Materia) => {
    const perf = perfMateria[m.id] || { questoes: 0, acertos: 0 };
    const errosNum = perf.questoes - perf.acertos;
    const taxa = perf.questoes > 0 ? Math.round((perf.acertos / perf.questoes) * 100) : 0;

    return (
      <div 
        key={m.id} 
        className="bg-[#0C0E12] border border-[#1E293B] p-3.5 rounded space-y-2.5 border-l-2"
        style={{ borderLeftColor: m.cor }}
      >
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-[#E2E8F0]">{m.nome}</span>
          <span className="px-1.5 py-0.5 text-[9px] font-bold rounded text-black font-mono" style={{ backgroundColor: m.cor }}>
            {m.sigla}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2" id={`fields-${m.id}`}>
          <div className="space-y-0.5">
            <label className="text-[9px] font-semibold text-[#64748B]">Questoes</label>
            <input 
              type="number"
              min="0"
              placeholder="0"
              value={perf.questoes || ''}
              onChange={(e) => handleMateriaChange(m.id, 'questoes', parseInt(e.target.value) || 0)}
              className="w-full bg-[#1E293B]/70 border border-[#2D3748] rounded p-1.5 min-h-[38px] text-base sm:text-xs text-center font-mono font-bold text-white focus:border-[#C5A059] outline-none"
            />
          </div>
          <div className="space-y-0.5">
            <label className="text-[9px] font-semibold text-emerald-400">Acertos</label>
            <input 
              type="number"
              min="0"
              max={perf.questoes}
              placeholder="0"
              value={perf.acertos || ''}
              onChange={(e) => handleMateriaChange(m.id, 'acertos', parseInt(e.target.value) || 0)}
              className="w-full bg-[#1E293B]/70 border border-[#2D3748] rounded p-1.5 min-h-[38px] text-base sm:text-xs text-center font-mono font-bold text-emerald-400 focus:border-[#C5A059] outline-none"
            />
          </div>
        </div>

        {perf.questoes > 0 && (
          <div className="flex justify-between text-[10px] text-[#64748B] pt-1 font-mono">
            <span>Erros: {errosNum}</span>
            <span className={taxa >= 80 ? 'text-[#C5A059] font-bold' : taxa >= 60 ? 'text-amber-400' : 'text-rose-400'}>
              Acertos: {taxa}%
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6" id="simulados-root">
      
      {/* Barra de título do painel */}
      <div className="bg-[#0F172A] border border-[#1E293B] rounded p-4 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4" id="simulados-toolbar">
        <div>
          <h3 className="text-base font-display font-medium text-white flex items-center gap-2">
            <Award size={18} className="text-[#C5A059]" />
            Controle de Simulados de Auditoria
          </h3>
          <p className="text-xs text-[#94A3B8] mt-0.5">Lance o espelho de notas do Estratégia e trackeie seu percentual de corte real.</p>
        </div>

        <button
          onClick={() => setMostrarNovoForm(!mostrarNovoForm)}
          className="w-full sm:w-auto px-4 py-2.5 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black rounded font-bold text-xs flex items-center justify-center gap-1.5 transition-all font-sans cursor-pointer"
        >
          <PlusCircle size={15} /> Registrar Gabarito de Simulado
        </button>
      </div>

      {/* FORM DE NOVO SIMULADO */}
      {mostrarNovoForm && (
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-4 sm:p-6 shadow-md border-l-4 border-l-[#C5A059] animate-scale-up" id="novo-form-simulado">
          <h4 className="text-sm font-display font-medium text-white mb-4 flex items-center gap-1.5 pb-2 border-b border-[#1E293B]">
            📝 Lançar Gabarito de Novo Simulado
          </h4>

          <form onSubmit={handleCadastrarSimulado} className="space-y-6">
            
            {/* Header Dados Gerais */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4" id="simulado-general-inputs">
              <div className="space-y-1">
                <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">Título do Simulado</label>
                <input 
                  type="text" 
                  placeholder="Ex: Simulado Excl. TCU Auditor - Estratégia"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  className="w-full bg-[#0C0E12] border border-[#2D3748] rounded p-2.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 text-[#E2E8F0] outline-none focus:border-[#C5A059]"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">Data Realização</label>
                <input 
                  type="date" 
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                  className="w-full bg-[#0C0E12] border border-[#2D3748] rounded p-2.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 text-[#E2E8F0] outline-none focus:border-[#C5A059]"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">Banca Reguladora</label>
                <input 
                  type="text" 
                  value={banca}
                  onChange={(e) => setBanca(e.target.value)}
                  className="w-full bg-[#0C0E12] border border-[#2D3748] rounded p-2.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 text-[#E2E8F0] outline-none focus:border-[#C5A059]"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">Tempo Gasto (min)</label>
                <input 
                  type="number"
                  min="1"
                  placeholder="Ex: 240 (opcional)"
                  value={tempoGastoMinutos}
                  onChange={(e) => setTempoGastoMinutos(e.target.value)}
                  className="w-full bg-[#0C0E12] border border-[#2D3748] rounded p-2.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 text-[#E2E8F0] outline-none focus:border-[#C5A059]"
                />
              </div>
            </div>

            {/* Performance detalhada por Matérias P1 / P2 */}
            <div className="space-y-5" id="simulado-subject-performance-editor">
              <div className="space-y-1">
                <h5 className="text-[11px] font-mono font-bold uppercase text-[#94A3B8] tracking-widest pl-1 border-l-2 border-[#C5A059]">Insira as Questões e Acertos de cada Matéria:</h5>
                <p className="text-[11px] text-[#64748B] font-sans">Organizado conforme a estrutura oficial do TCU: P1 (Conhecimentos Gerais) e P2 (Conhecimentos Específicos).</p>
              </div>

              {/* Bloco P1 — Conhecimentos Gerais */}
              <div className="space-y-3 bg-[#0C0E12]/60 p-3.5 rounded border border-[#1E293B]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1E293B]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 bg-[#1E293B] text-[#38BDF8] border border-[#0284C7]/40 rounded text-[10px] font-mono font-bold">
                      P1 — Conhecimentos Gerais ({materiasP1.length} Matérias / 100 Qs)
                    </span>
                    <span className="text-[10px] font-mono text-[#64748B]">Corte TCU: ≥ 50%</span>
                  </div>
                  {subtotalP1.q > 0 && (
                    <span className={`text-[11px] font-mono font-bold ${taxaP1Form >= 50 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      Subtotal P1: {subtotalP1.a}/{subtotalP1.q} ({taxaP1Form}%) {taxaP1Form >= 50 ? '✓' : '⚠️ <50%'}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" id="subject-fields-grid-p1">
                  {materiasP1.map(renderMateriaCard)}
                </div>
              </div>

              {/* Bloco P2 — Conhecimentos Específicos */}
              <div className="space-y-3 bg-[#0C0E12]/60 p-3.5 rounded border border-[#1E293B]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1E293B]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 bg-[#1E293B] text-[#A855F7] border border-[#9333EA]/40 rounded text-[10px] font-mono font-bold">
                      P2 — Conhecimentos Específicos ({materiasP2.length} Matérias / 100 Qs)
                    </span>
                    <span className="text-[10px] font-mono text-[#64748B]">Corte TCU: ≥ 50%</span>
                  </div>
                  {subtotalP2.q > 0 && (
                    <span className={`text-[11px] font-mono font-bold ${taxaP2Form >= 50 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      Subtotal P2: {subtotalP2.a}/{subtotalP2.q} ({taxaP2Form}%) {taxaP2Form >= 50 ? '✓' : '⚠️ <50%'}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" id="subject-fields-grid-p2">
                  {materiasP2.map(renderMateriaCard)}
                </div>
              </div>
            </div>

            {/* Observações */}
            <div className="space-y-1">
              <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">Anotações e Próximos Passos</label>
              <textarea 
                placeholder="Insira as principais falhas ocorridas e metas para o próximo ciclo de estudos do Estratégia."
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                className="w-full bg-[#0C0E12] border border-[#2D3748] rounded p-2.5 text-xs text-[#E2E8F0] h-20 resize-none font-sans outline-none focus:border-[#C5A059] transition-colors"
              />
            </div>

            {/* Ações */}
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2" id="simulado-form-footer">
              <button
                type="button"
                onClick={() => setMostrarNovoForm(false)}
                className="w-full sm:w-auto px-4 py-2.5 bg-[#1E293B] hover:bg-[#1E293B]/80 text-[#94A3B8] border border-[#2D3748] rounded text-xs font-semibold cursor-pointer transition-colors text-center"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="w-full sm:w-auto px-5 py-2.5 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black rounded text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Check size={14} /> Registrar Simulado
              </button>
            </div>

          </form>
        </div>
      )}

      {/* LISTA DE SIMULADOS CADASTRADOS */}
      <div className="space-y-3" id="simulados-accordion-list">
        {simulados.length > 0 ? (
          simulados.map(sim => {
            const exp = expandidoId === sim.id;
            const percentual = Math.round((sim.questoesAcertadas / (sim.totalQuestoes || 1)) * 100) || 0;

            const isP1Id = (id: string) => {
              const mat = materias.find(m => casarMateriaLog(m, id));
              return isMateriaP1(mat || { id });
            };

            let p1Q = 0, p1A = 0;
            let p2Q = 0, p2A = 0;
            if (sim.desempenhoPorMateria) {
              Object.entries(sim.desempenhoPorMateria).forEach(([mId, perf]) => {
                if (isP1Id(mId)) {
                  p1Q += (perf.questoes || 0);
                  p1A += (perf.acertos || 0);
                } else {
                  p2Q += (perf.questoes || 0);
                  p2A += (perf.acertos || 0);
                }
              });
            }
            const corteTCU = avaliarCorteTCU(p1A, p1Q, p2A, p2Q, sim.questoesAcertadas, sim.totalQuestoes);

            const materiasSimP1 = Object.entries(sim.desempenhoPorMateria || {}).filter(([mId]) => isP1Id(mId));
            const materiasSimP2 = Object.entries(sim.desempenhoPorMateria || {}).filter(([mId]) => !isP1Id(mId));

            return (
              <div 
                key={sim.id}
                className={`bg-[#0F172A] border rounded shadow-sm overflow-hidden transition-all ${exp ? 'border-[#C5A059]/50 shadow-md' : 'border-[#1E293B]'}`}
              >
                {/* Accordion Cabeçalho do Simulado */}
                <div 
                  onClick={() => toggleExpandido(sim.id)}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-[#1E293B]/25 transition-colors select-none"
                >
                  <div className="flex items-start space-x-3.5">
                    <div className={`p-2.5 rounded shrink-0 border ${sim.realizado === false ? 'bg-[#0C0E12] text-[#64748B] border-[#1E293B]' : percentual >= 80 ? 'bg-[#0E1B1E] text-[#C5A059] border-[#C5A059]/20' : 'bg-[#0C0E12] text-[#64748B] border-[#1E293B]'}`}>
                      <Star size={18} className={sim.realizado !== false && percentual >= 80 ? 'fill-current' : ''} />
                    </div>
                    <div>
                      <h4 className="text-sm font-display font-semibold text-white leading-tight">{sim.titulo}</h4>
                      
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#64748B] mt-1.5">
                        <span className="flex items-center gap-1 font-mono text-[#94A3B8]">
                          <Calendar size={11} /> {new Date(sim.data).toLocaleDateString('pt-BR')}
                        </span>
                        <span>•</span>
                        <span className="bg-[#1E293B] border border-[#2D3748] px-1.5 py-0.5 rounded text-[#94A3B8] font-mono text-[9px] font-semibold uppercase">{sim.banca}</span>
                        <span>•</span>
                        <span className="font-semibold text-[#94A3B8]">{sim.totalQuestoes} questões</span>
                        {(sim.tempoGastoMinutos ?? 0) > 0 && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-[#94A3B8]">{sim.tempoGastoMinutos} min</span>
                          </>
                        )}
                        {sim.realizado === false && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-[#1E293B] text-[#94A3B8] border border-[#334155]">
                            Modelo Planejado
                          </span>
                        )}
                      </div>

                      {/* Badges de corte eliminatório do TCU: P1 >= 50%, P2 >= 50%, Global >= 60% */}
                      {sim.realizado === false ? (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#1E293B] text-[#94A3B8] border border-[#334155]">
                            Aguardando Realização
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {p1Q > 0 && (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${corteTCU.passouP1 ? 'bg-emerald-950/30 text-emerald-400 border-emerald-500/30' : 'bg-rose-950/30 text-rose-400 border-rose-500/30'}`}>
                              P1: {p1A}/{p1Q} ({corteTCU.p1Pct}%) {corteTCU.passouP1 ? '✓ (≥50%)' : '✕ (<50%)'}
                            </span>
                          )}
                          {p2Q > 0 && (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${corteTCU.passouP2 ? 'bg-emerald-950/30 text-emerald-400 border-emerald-500/30' : 'bg-rose-950/30 text-rose-400 border-rose-500/30'}`}>
                              P2: {p2A}/{p2Q} ({corteTCU.p2Pct}%) {corteTCU.passouP2 ? '✓ (≥50%)' : '✕ (<50%)'}
                            </span>
                          )}
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${corteTCU.classificado ? 'bg-[#C5A059]/10 text-[#C5A059] border-[#C5A059]/30' : 'bg-rose-950/30 text-rose-400 border-rose-500/30'}`}>
                            {corteTCU.statusTexto}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Detalhes de Score Geral */}
                  <div className="flex items-center justify-between sm:justify-end gap-5 border-t sm:border-t-0 border-[#1E293B]/40 pt-2 sm:pt-0">
                    <div className="text-right">
                      <span className="text-[9px] font-mono font-bold text-[#64748B] block uppercase tracking-wider">Aproveitamento</span>
                      <span className={`text-sm sm:text-base font-black font-mono ${sim.realizado === false ? 'text-[#64748B]' : percentual >= 80 ? 'text-[#C5A059]' : percentual >= 70 ? 'text-amber-450' : 'text-rose-400'}`}>
                        {sim.realizado === false ? 'Pendente' : `${percentual}% acertos`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => handleExcluirSimulado(sim.id, e)}
                        className="p-2 hover:bg-rose-950/20 text-[#475569] hover:text-rose-455 rounded transition-colors cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                      {exp ? <ChevronUp className="text-[#64748B]" /> : <ChevronDown className="text-[#64748B]" />}
                    </div>
                  </div>
                </div>

                {/* VISUALIZAÇÃO INTERNA DETALHADA POR MATÉRIA NO SIMULADO (P1 vs P2) */}
                {exp && (
                  <div className="p-5 bg-[#0C0E12] border-t border-[#1E293B] leading-normal animate-slide-up space-y-5 font-sans" id={`simulated-breakdowns-${sim.id}`}>
                    
                    {/* Seção P1 — Conhecimentos Gerais */}
                    {materiasSimP1.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1.5 border-b border-[#1E293B]">
                          <span className="text-[10px] font-mono font-bold uppercase text-[#38BDF8] tracking-wider flex items-center gap-1.5">
                            <Target size={13} className="text-[#38BDF8]" /> P1 — Conhecimentos Gerais ({materiasSimP1.length} Matérias / 100 Qs)
                          </span>
                          {p1Q > 0 && (
                            <span className={`text-[10px] font-mono font-bold ${corteTCU.passouP1 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              Total P1: {p1A}/{p1Q} ({corteTCU.p1Pct}%) — {corteTCU.passouP1 ? 'Aprovado (≥50%)' : 'Eliminado (<50%)'}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                          {materiasSimP1.map(([materiaId, perf]) => {
                            const mat = materias.find(m => casarMateriaLog(m, materiaId));
                            const matPerc = perf.questoes > 0 ? Math.round((perf.acertos / perf.questoes) * 100) : 0;
                            if (!mat) return null;

                            return (
                              <div key={materiaId} className="bg-[#0F172A] border border-[#1E293B] rounded p-3.5 space-y-2">
                                <div className="flex justify-between items-center text-xs font-bold text-white gap-1.5">
                                  <span className="truncate flex-1 min-w-0">{mat.sigla} - {mat.nome}</span>
                                  <span className="font-mono text-[#94A3B8] font-normal text-[10px] shrink-0">({perf.acertos}/{perf.questoes})</span>
                                </div>
                                <div className="w-full bg-[#0C0E12] h-1 rounded-full overflow-hidden">
                                  <div className="h-full rounded-full" style={{ width: `${matPerc}%`, backgroundColor: mat.cor }} />
                                </div>
                                <div className="flex justify-between items-center text-[10px] pt-0.5">
                                  <span className="text-[#64748B] font-mono">Erros: {perf.erros}</span>
                                  <span className={`font-bold font-mono ${matPerc >= 85 ? 'text-[#C5A059]' : matPerc >= 70 ? 'text-emerald-450' : 'text-rose-450'}`}>
                                    {matPerc}%
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Seção P2 — Conhecimentos Específicos */}
                    {materiasSimP2.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1.5 border-b border-[#1E293B]">
                          <span className="text-[10px] font-mono font-bold uppercase text-[#A855F7] tracking-wider flex items-center gap-1.5">
                            <Target size={13} className="text-[#A855F7]" /> P2 — Conhecimentos Específicos ({materiasSimP2.length} Matérias / 100 Qs)
                          </span>
                          {p2Q > 0 && (
                            <span className={`text-[10px] font-mono font-bold ${corteTCU.passouP2 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              Total P2: {p2A}/{p2Q} ({corteTCU.p2Pct}%) — {corteTCU.passouP2 ? 'Aprovado (≥50%)' : 'Eliminado (<50%)'}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                          {materiasSimP2.map(([materiaId, perf]) => {
                            const mat = materias.find(m => casarMateriaLog(m, materiaId));
                            const matPerc = perf.questoes > 0 ? Math.round((perf.acertos / perf.questoes) * 100) : 0;
                            if (!mat) return null;

                            return (
                              <div key={materiaId} className="bg-[#0F172A] border border-[#1E293B] rounded p-3.5 space-y-2">
                                <div className="flex justify-between items-center text-xs font-bold text-white gap-1.5">
                                  <span className="truncate flex-1 min-w-0">{mat.sigla} - {mat.nome}</span>
                                  <span className="font-mono text-[#94A3B8] font-normal text-[10px] shrink-0">({perf.acertos}/{perf.questoes})</span>
                                </div>
                                <div className="w-full bg-[#0C0E12] h-1 rounded-full overflow-hidden">
                                  <div className="h-full rounded-full" style={{ width: `${matPerc}%`, backgroundColor: mat.cor }} />
                                </div>
                                <div className="flex justify-between items-center text-[10px] pt-0.5">
                                  <span className="text-[#64748B] font-mono">Erros: {perf.erros}</span>
                                  <span className={`font-bold font-mono ${matPerc >= 85 ? 'text-[#C5A059]' : matPerc >= 70 ? 'text-emerald-450' : 'text-rose-450'}`}>
                                    {matPerc}%
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Observações */}
                    {sim.observacoes && (
                      <div className="bg-[#1E293B]/30 border border-[#C5A059]/20 p-4 rounded text-xs text-[#C5A059] leading-relaxed space-y-1.5" id="mock-observation-bubble">
                        <span className="font-bold flex items-center gap-1 text-[#E2E8F0]">
                          <AlertTriangle size={13} className="text-[#C5A059]" />
                          Autoanálise do Aluno:
                        </span>
                        <p className="font-normal font-sans italic text-[#E2E8F0]/90">"{sim.observacoes}"</p>
                      </div>
                    )}

                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="bg-[#0F172A] border border-[#1E293B] rounded p-10 text-center text-[#64748B]" id="no-simulated-records">
            <Award size={32} className="text-[#1E293B] mx-auto mb-2" />
            <p className="font-semibold text-white">Nenhum simulado registrado no histórico.</p>
            <p className="text-xs text-[#94A3B8]">Clique em "Registrar Gabarito" acima para lançar suas métricas de simulados.</p>
          </div>
        )}
      </div>

    </div>
  );
}
