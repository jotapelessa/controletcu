import React, { useState, useEffect } from 'react';
import { Materia, RevisaoEspacada, StatusAula } from '../types';
import { Calendar, CheckCircle2, ChevronRight, Play, AlertCircle, PlusCircle, CheckCircle, Clock } from 'lucide-react';
import { getHojeBrasiliaStr, formatarDataBrasilia, calcularDiferencaDiasBrasilia } from '../utils/dateUtils';
import { casarMateriaLog } from '../utils/historicoMerger';
import { isAulaConcluidaEfetiva } from '../utils/aulaUtils';

interface RevisaoProps {
  materias: Materia[];
  revisoes: RevisaoEspacada[];
  onSalvarRevisoes: (novasRevisoes: RevisaoEspacada[]) => void;
  onAdicionarLog?: (novoLog: any) => void;
}

export default function RevisoesEspacadas({ materias, revisoes, onSalvarRevisoes, onAdicionarLog }: RevisaoProps) {
  const [tabAtiva, setTabAtiva] = useState<'pendentes' | 'futuras' | 'concluidas'>('pendentes');
  const [mostrarNovoForm, setMostrarNovoForm] = useState(false);

  // Modo metodológico de revisão: 'ciclo_disciplina' (método do aluno - retorno à Aula 01 após fechar edital) vs 'ebbinghaus_srs'
  const [modoRevisao, setModoRevisao] = useState<'ciclo_disciplina' | 'ebbinghaus_srs'>(() => {
    const salvo = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_modo_revisao') : null;
    return (salvo as any) || 'ciclo_disciplina';
  });

  const handleTrocarModoRevisao = (novoModo: 'ciclo_disciplina' | 'ebbinghaus_srs') => {
    setModoRevisao(novoModo);
    if (typeof window !== 'undefined') {
      localStorage.setItem('superestrategico_modo_revisao', novoModo);
      window.dispatchEvent(new Event('superestrategico_config_updated'));
    }
  };

  // Sincronizar modoRevisao quando chegar atualização remota ou de outro componente
  useEffect(() => {
    const syncModo = () => {
      try {
        const salvo = localStorage.getItem('superestrategico_modo_revisao');
        if (salvo === 'ciclo_disciplina' || salvo === 'ebbinghaus_srs') {
          setModoRevisao(prev => (prev !== salvo ? salvo : prev));
        }
      } catch {}
    };
    window.addEventListener('superestrategico_remote_sync', syncModo);
    window.addEventListener('superestrategico_config_updated', syncModo);
    return () => {
      window.removeEventListener('superestrategico_remote_sync', syncModo);
      window.removeEventListener('superestrategico_config_updated', syncModo);
    };
  }, []);

  // Estados do Modal Ágil de Conclusão de Revisão com Telemetria de Estudo
  const [revisaoModalConclusao, setRevisaoModalConclusao] = useState<RevisaoEspacada | null>(null);
  const [duracaoMinutosRevisao, setDuracaoMinutosRevisao] = useState<number>(15);
  const [questoesResolvidasRev, setQuestoesResolvidasRev] = useState<number>(0);
  const [questoesAcertadasRev, setQuestoesAcertadasRev] = useState<number>(0);
  const [questoesErradasRev, setQuestoesErradasRev] = useState<number>(0);
  const [observacoesRevisao, setObservacoesRevisao] = useState<string>('');

  // Form States
  const [materiaId, setMateriaId] = useState('');
  const [aulaId, setAulaId] = useState('');
  const [titulo, setTitulo] = useState('');
  const [intervaloInicial, setIntervaloInicial] = useState<number>(1); // 1 dia

  const hojeStrState = getHojeBrasiliaStr();

  // Identificar matérias e aulas para o form
  const materiaSelecionada = materias.find(m => m.id === materiaId);

  // Filtragem de Revisões (ACH-F12-03: suporta IDs canônicos, aliases e siglas)
  const revisoesProcessadas = revisoes.map(r => {
    const mat = materias.find(m => casarMateriaLog(m, r.materiaId));
    const alvoDia = formatarDataBrasilia(r.dataRevisaoAlvo);
    const hojeDia = hojeStrState;

    const atrasada = !r.concluida && alvoDia < hojeDia;
    const paraHoje = !r.concluida && alvoDia === hojeDia;

    return {
      ...r,
      materiaNome: mat ? mat.nome : 'Geral',
      materiaCor: mat ? mat.cor : '#94a3b8',
      materiaSigla: mat ? mat.sigla : 'TCU',
      atrasada,
      paraHoje
    };
  });

  const pendentes = revisoesProcessadas.filter(r => !r.concluida && (r.atrasada || r.paraHoje));
  const futuras = revisoesProcessadas.filter(r => !r.concluida && !r.atrasada && !r.paraHoje);
  const concluidas = revisoesProcessadas.filter(r => r.concluida);

  const getEtapaNome = (etapa: number) => {
    switch (etapa) {
      case 1: return 'Etapa 1 (24 Horas)';
      case 2: return 'Etapa 2 (7 Dias)';
      case 3: return 'Etapa 3 (30 Dias)';
      case 99: return 'Ciclo 2 (Retorno Aula 01)';
      default: return 'Fixado na memória';
    }
  };

  // Avançar Etapa de Revisão Espaçada (24h -> 7d -> 30d -> Concluído) com telemetria
  const handleRealizarRevisao = (
    id: string,
    bypassModal = false,
    opcoesLog?: { duracaoMinutos?: number; questoesResolvidas?: number; questoesAcertadas?: number; questoesErradas?: number; comentarios?: string }
  ) => {
    const rev = revisoes.find(r => r.id === id);
    if (!rev) return;

    if (!bypassModal) {
      setRevisaoModalConclusao(rev);
      setDuracaoMinutosRevisao(15);
      setQuestoesResolvidasRev(0);
      setQuestoesAcertadasRev(0);
      setQuestoesErradasRev(0);
      setObservacoesRevisao(`Revisão Espaçada (${getEtapaNome(rev.etapa)}) - ${rev.titulo}`);
      return;
    }

    concluirRevisaoComTelemetria(rev, opcoesLog?.duracaoMinutos ?? 15, {
      questoesResolvidas: opcoesLog?.questoesResolvidas ?? 0,
      questoesAcertadas: opcoesLog?.questoesAcertadas ?? 0,
      questoesErradas: opcoesLog?.questoesErradas ?? 0,
      comentarios: opcoesLog?.comentarios
    });
  };

  const concluirRevisaoComTelemetria = (
    rev: RevisaoEspacada,
    duracaoMin: number,
    questoes: { questoesResolvidas: number; questoesAcertadas: number; questoesErradas: number; comentarios?: string }
  ) => {
    const hoje = new Date();
    let novoIntervalo = 1;
    let novaEtapa = rev.etapa;
    let concluidaCompleta = false;

    // Calcular atraso em dias em relação à data alvo original (fuso de Brasília)
    let diasAtraso = 0;
    let dataAlvoOriginal: Date | null = null;
    if (rev.dataRevisaoAlvo) {
      dataAlvoOriginal = new Date(rev.dataRevisaoAlvo);
      if (!isNaN(dataAlvoOriginal.getTime())) {
        diasAtraso = Math.max(0, calcularDiferencaDiasBrasilia(rev.dataRevisaoAlvo, getHojeBrasiliaStr()));
      }
    }

    if (rev.etapa === 1) {
      // Estágio 24h feito -> Próxima revisão em 7 dias
      novoIntervalo = 7;
      novaEtapa = 2;
      // Se concluída com pequeno atraso (<= 3 dias), preserva âncora na data planejada original
      // Se atraso maior, ancora na data atual sem esticar artificialmente
      if (dataAlvoOriginal && diasAtraso > 0 && diasAtraso <= 3) {
        hoje.setTime(dataAlvoOriginal.getTime() + (7 * 24 * 60 * 60 * 1000));
        // Se a data ancorada calculada for no passado ou hoje, agenda para no mínimo amanhã
        if (hoje <= new Date()) {
          const amanha = new Date();
          amanha.setDate(amanha.getDate() + 1);
          hoje.setTime(amanha.getTime());
        }
      } else {
        hoje.setDate(hoje.getDate() + 7);
      }
    } else if (rev.etapa === 2) {
      // Estágio 7d feito -> Próxima revisão em 30 dias
      novoIntervalo = 30;
      novaEtapa = 3;
      // Se concluída com pequeno atraso (<= 7 dias), preserva âncora da curva Ebbinghaus
      if (dataAlvoOriginal && diasAtraso > 0 && diasAtraso <= 7) {
        hoje.setTime(dataAlvoOriginal.getTime() + (30 * 24 * 60 * 60 * 1000));
        if (hoje <= new Date()) {
          const amanha = new Date();
          amanha.setDate(amanha.getDate() + 1);
          hoje.setTime(amanha.getTime());
        }
      } else {
        hoje.setDate(hoje.getDate() + 30);
      }
    } else {
      // Estágio 30d (ou >= 3) feito -> Conclui totalmente a repetição espaçada!
      concluidaCompleta = true;
    }

    const historicoAtualizado = [
      ...rev.historico,
      { data: new Date().toISOString(), status: 'concluida' as const }
    ];

    const novasRevisoes = revisoes.map(r => {
      if (r.id !== rev.id) return r;
      return {
        ...r,
        concluida: concluidaCompleta,
        etapa: novaEtapa,
        intervaloDias: novoIntervalo,
        dataRevisaoAlvo: hoje.toISOString(),
        historico: historicoAtualizado
      };
    });

    onSalvarRevisoes(novasRevisoes);

    if (onAdicionarLog) {
      const qResolv = Math.max(0, questoes.questoesResolvidas);
      const qAcert = Math.min(qResolv, Math.max(0, questoes.questoesAcertadas));
      let qErr = Math.max(0, questoes.questoesErradas);
      if (qAcert + qErr !== qResolv) {
        qErr = Math.max(0, qResolv - qAcert);
      }
      onAdicionarLog({
        materiaId: rev.materiaId,
        aulaId: rev.aulaId,
        duracaoMinutos: Math.max(1, duracaoMin),
        questoesResolvidas: qResolv,
        questoesAcertadas: qAcert,
        questoesErradas: qErr,
        data: new Date().toISOString(),
        tipo: 'Revisão',
        comentarios: questoes.comentarios || `Revisão Espaçada (${getEtapaNome(rev.etapa)}) - ${rev.titulo}`
      });
    }

    setRevisaoModalConclusao(null);
  };

  const handleExcluirRevisao = (id: string) => {
    if (confirm("Tem certeza que deseja remover esta meta de revisão?")) {
      const novas = revisoes.filter(r => r.id !== id);
      onSalvarRevisoes(novas);
    }
  };

  const handleCadastrarRevisao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!materiaId || !aulaId) {
      alert("Por favor selecione a matéria e a respectiva aula do Estratégia.");
      return;
    }

    const dataAlvoStrObj = new Date();
    dataAlvoStrObj.setDate(dataAlvoStrObj.getDate() + intervaloInicial);

    const nova: RevisaoEspacada = {
      id: `rev_${Date.now()}`,
      materiaId,
      aulaId,
      titulo: titulo || `Revisão - ${materiaSelecionada?.sigla}: Aula cadastrada`,
      dataCriacao: new Date().toISOString(),
      dataRevisaoAlvo: dataAlvoStrObj.toISOString(),
      intervaloDias: intervaloInicial,
      concluida: false,
      etapa: intervaloInicial <= 1 ? 1 : (intervaloInicial <= 7 ? 2 : (intervaloInicial < 30 ? 2 : 3)),
      historico: [
        { data: new Date().toISOString(), status: 'agendada' }
      ]
    };

    onSalvarRevisoes([...revisoes, nova]);
    setMostrarNovoForm(false);
    setMateriaId('');
    setAulaId('');
    setTitulo('');
    setIntervaloInicial(1);
  };

  // Progresso de conclusão por disciplina para o Método de Ciclo Fechado (ACH-F13-03)
  const progressoDisciplinas = materias.map(m => {
    const totalAulas = m.aulas?.length || 0;
    const concluidas = m.aulas ? m.aulas.filter(isAulaConcluidaEfetiva).length : 0;
    const pct = totalAulas > 0 ? Math.round((concluidas / totalAulas) * 100) : 0;
    const primeiraNaoConcluida = m.aulas ? m.aulas.find(a => !isAulaConcluidaEfetiva(a)) : null;
    const todasConcluidas = totalAulas > 0 && concluidas === totalAulas;

    return {
      materia: m,
      totalAulas,
      concluidas,
      pct,
      todasConcluidas,
      proximaAula: primeiraNaoConcluida ? primeiraNaoConcluida.titulo : 'Todas concluídas'
    };
  });

  return (
    <div className="space-y-6" id="revisoes-root">
      
      {/* SELETOR DE METODOLOGIA DE REVISÃO */}
      <div className="bg-gradient-to-r from-[#0F172A] via-[#131E35] to-[#0F172A] border border-[#1E293B] rounded-xl p-4 sm:p-5 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-white font-display">Metodologia de Revisão</h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30 font-bold uppercase">
              {modoRevisao === 'ciclo_disciplina' ? 'Método TCU (Edital Fechado)' : 'SRS Ebbinghaus (24h/7d/30d)'}
            </span>
          </div>
          <p className="text-xs text-[#94A3B8] mt-1">
            {modoRevisao === 'ciclo_disciplina'
              ? 'Revisões ativadas após concluir 100% das aulas da matéria, retornando à Aula 01 para Ciclo 2 sem prazos diários forçados.'
              : 'Agendamento espaçado clássico baseado na curva do esquecimento (24h após a aula, 7 dias e 30 dias).'}
          </p>
        </div>

        <div className="flex bg-[#0C0E12] p-1 rounded-lg border border-[#1E293B] shrink-0">
          <button
            onClick={() => handleTrocarModoRevisao('ciclo_disciplina')}
            className={`px-3 py-1.5 rounded text-xs font-semibold transition-all cursor-pointer ${
              modoRevisao === 'ciclo_disciplina' ? 'bg-[#C5A059] text-black font-bold shadow' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            🎯 Ciclo por Disciplina
          </button>
          <button
            onClick={() => handleTrocarModoRevisao('ebbinghaus_srs')}
            className={`px-3 py-1.5 rounded text-xs font-semibold transition-all cursor-pointer ${
              modoRevisao === 'ebbinghaus_srs' ? 'bg-[#1E293B] text-white shadow' : 'text-[#64748B] hover:text-[#94A3B8]'
            }`}
          >
            ⏱️ Ebbinghaus (24h/7d)
          </button>
        </div>
      </div>

      {/* QUADRO DE CICLOS POR DISCIPLINA (MÉTODO DO ALUNO) */}
      {modoRevisao === 'ciclo_disciplina' && (
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
            <div>
              <h4 className="text-sm font-bold font-mono uppercase text-white tracking-wider flex items-center gap-2">
                <CheckCircle size={16} className="text-[#C5A059]" />
                Status dos Ciclos do Edital (17 Disciplinas)
              </h4>
              <p className="text-[11px] text-[#94A3B8]">
                Avanço contínuo até fechar 100% dos tópicos da matéria para retornar à Aula 01 no Ciclo 2
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-[#C5A059]">
              {progressoDisciplinas.filter(p => p.todasConcluidas).length} de 17 Fechadas
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
            {progressoDisciplinas.map(pd => (
              <div
                key={pd.materia.id}
                className={`p-3.5 rounded-lg border transition-all ${
                  pd.todasConcluidas
                    ? 'bg-[#C5A059]/10 border-[#C5A059]/40 shadow-sm'
                    : 'bg-[#0C0E12] border-[#1E293B]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded text-black" style={{ backgroundColor: pd.materia.cor }}>
                    {pd.materia.sigla}
                  </span>
                  <span className={`text-xs font-mono font-bold ${pd.todasConcluidas ? 'text-[#C5A059]' : 'text-slate-400'}`}>
                    {pd.pct}%
                  </span>
                </div>

                <div className="font-semibold text-xs text-white mt-1.5 truncate" title={pd.materia.nome}>
                  {pd.materia.nome}
                </div>

                <div className="w-full bg-[#1E293B] h-1.5 rounded-full mt-2 overflow-hidden">
                  <div
                    className={`h-full transition-all ${pd.todasConcluidas ? 'bg-[#C5A059]' : 'bg-sky-500'}`}
                    style={{ width: `${pd.pct}%` }}
                  />
                </div>

                <div className="text-[10px] text-[#64748B] font-mono mt-2 flex items-center justify-between">
                  <span>{pd.concluidas}/{pd.totalAulas} aulas</span>
                  <span className={pd.todasConcluidas ? 'text-[#C5A059] font-bold' : ''}>
                    {pd.todasConcluidas ? '🎉 Pronto p/ Ciclo 2' : 'Ciclo 1 Ativo'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      
      {/* Botões Superiores e Tabuladores */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#0F172A] border border-[#1E293B] rounded p-4 shadow-sm" id="revisions-toolbar">
        
        {/* Filtros tabs */}
        <div className="flex space-x-1 bg-[#0C0E12] p-1 rounded border border-[#1E293B] overflow-x-auto no-scrollbar whitespace-nowrap touch-pan-x w-full sm:w-auto" id="tabs-repeticao">
          <button
            onClick={() => setTabAtiva('pendentes')}
            className={`px-3 sm:px-4 py-2 rounded-sm text-xs font-semibold tracking-wide transition-all shrink-0 cursor-pointer ${tabAtiva === 'pendentes' ? 'bg-[#1E293B] text-white shadow-xs' : 'text-[#64748B] hover:text-[#E2E8F0]'}`}
          >
            Para Hoje e Atrasadas ({pendentes.length})
          </button>
          <button
            onClick={() => setTabAtiva('futuras')}
            className={`px-3 sm:px-4 py-2 rounded-sm text-xs font-semibold tracking-wide transition-all shrink-0 cursor-pointer ${tabAtiva === 'futuras' ? 'bg-[#1E293B] text-white shadow-xs' : 'text-[#64748B] hover:text-[#E2E8F0]'}`}
          >
            Próximos Dias ({futuras.length})
          </button>
          <button
            onClick={() => setTabAtiva('concluidas')}
            className={`px-3 sm:px-4 py-2 rounded-sm text-xs font-semibold tracking-wide transition-all shrink-0 cursor-pointer ${tabAtiva === 'concluidas' ? 'bg-[#1E293B] text-white shadow-xs' : 'text-[#64748B] hover:text-[#E2E8F0]'}`}
          >
            Arquivadas / Feitas ({concluidas.length})
          </button>
        </div>

        {/* Criar nova revisão */}
        <button
          onClick={() => setMostrarNovoForm(!mostrarNovoForm)}
          className="w-full sm:w-auto px-4 py-2.5 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black rounded font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <PlusCircle size={15} /> Agendar Revisão Metódica
        </button>

      </div>

      {/* FORM DE CADASTRO DE REVISÃO ESPAÇADA MANUAL */}
      {mostrarNovoForm && (
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-5 shadow-sm animate-scale-up" id="novo-form-revisao">
          <h4 className="text-sm font-display font-medium text-white mb-4 flex items-center gap-2 border-b border-[#1E293B] pb-2.5">
            <Calendar size={16} className="text-[#C5A059]" />
            Configurar Nova Meta de Revisão Espaçada
          </h4>

          <form onSubmit={handleCadastrarRevisao} className="grid grid-cols-1 md:grid-cols-4 gap-4">
            
            {/* Escolha Matéria */}
            <div className="md:col-span-1 space-y-1">
              <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase tracking-widest block">1. Curso Estratégia</label>
              <select
                value={materiaId}
                onChange={(e) => { setMateriaId(e.target.value); setAulaId(''); }}
                className="w-full bg-[#0C0E12] border border-[#2D3748] rounded px-3 py-2 text-xs text-[#E2E8F0] outline-none focus:border-[#C5A059]"
                required
              >
                <option value="">Selecione o Curso...</option>
                {materias.map(m => (
                  <option key={m.id} value={m.id} className="bg-[#0F172A]">{m.sigla} - {m.nome}</option>
                ))}
              </select>
            </div>

            {/* Escolha Aula */}
            <div className="md:col-span-1 space-y-1">
              <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase tracking-widest block">2. Aula / Assunto</label>
              <select
                value={aulaId}
                onChange={(e) => {
                  setAulaId(e.target.value);
                  const selectedAul = materiaSelecionada?.aulas.find(a => a.id === e.target.value);
                  if (selectedAul) setTitulo(`Revisar - ${materiaSelecionada?.sigla}: Aula ${selectedAul.numero}`);
                }}
                disabled={!materiaId}
                className="w-full bg-[#0C0E12] border border-[#2D3748] rounded px-3 py-2 text-xs text-[#E2E8F0] outline-none disabled:opacity-30 focus:border-[#C5A059]"
                required
              >
                <option value="">Selecione o Tópico...</option>
                {materiaSelecionada?.aulas.map(a => (
                  <option key={a.id} value={a.id} className="bg-[#0F172A]">Aula {a.numero.toString().padStart(2, '0')} - {a.titulo}</option>
                ))}
              </select>
            </div>

            {/* Intervalo Inicial */}
            <div className="md:col-span-1 space-y-1">
              <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase tracking-widest block">3. Intervalo Inicial</label>
              <select
                value={intervaloInicial}
                onChange={(e) => setIntervaloInicial(parseInt(e.target.value))}
                className="w-full bg-[#0C0E12] border border-[#2D3748] rounded px-3 py-2 text-xs text-[#E2E8F0] outline-none focus:border-[#C5A059]"
              >
                <option value={1} className="bg-[#0F172A]">24 Horas (Recomenda-se após teoria)</option>
                <option value={7} className="bg-[#0F172A]">7 Dias (Perfeito para fixação secundária)</option>
                <option value={30} className="bg-[#0F172A]">30 Dias (Blindagem contra curva de esquecimento)</option>
              </select>
            </div>

            {/* Salvar */}
            <div className="md:col-span-1 flex items-end gap-2">
              <button
                type="submit"
                className="w-full bg-[#C5A059] hover:bg-[#C5A059]/90 text-black rounded py-2 text-xs font-semibold cursor-pointer"
              >
                Agendar e Ativar
              </button>
              <button
                type="button"
                onClick={() => setMostrarNovoForm(false)}
                className="bg-[#1E293B] hover:bg-[#1E293B]/80 text-[#94A3B8] border border-[#2D3748] rounded py-2 px-3 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            </div>

          </form>
        </div>
      )}

      {/* RENDERIZADOR DAS TABS */}
      <div className="space-y-3" id="spaced-cards-renderer">
        
        {/* TAB PENDENTES */}
        {tabAtiva === 'pendentes' && (
          pendentes.length > 0 ? (
            pendentes.map(r => (
              <div 
                key={r.id}
                className={`bg-[#0F172A] border p-5 rounded flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all hover:border-[#C5A059]/30 shadow-sm ${r.atrasada ? 'border-rose-950 bg-rose-950/10' : 'border-[#1E293B]'}`}
              >
                <div className="flex items-start space-x-4">
                  <div className={`p-2.5 rounded shrink-0 border ${r.atrasada ? 'bg-rose-550/10 text-rose-400 border-rose-500/20' : 'bg-[#0C0E12] text-[#C5A059] border-[#1E293B]'}`}>
                    <Calendar size={22} className={r.atrasada ? 'animate-bounce' : ''} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-mono font-black uppercase px-1.5 py-0.5 rounded text-black" style={{ backgroundColor: r.materiaCor }}>
                        {r.materiaSigla}
                      </span>
                      <span className="text-xs font-bold text-[#94A3B8]">{r.materiaNome}</span>
                    </div>

                    <h4 className="text-sm font-bold text-white mt-1.5 font-sans leading-normal">{r.titulo}</h4>
                    
                    <div className="flex items-center gap-3 text-[10px] text-[#64748B] mt-1.5 pb-1">
                      <span className="font-mono flex items-center gap-1 text-[#94A3B8]">
                        <Clock size={11} /> Alvo: {new Date(r.dataRevisaoAlvo).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                      </span>
                      <span>•</span>
                      <span className="bg-[#1E293B] text-[#94A3B8] border border-[#2D3748] font-mono font-bold px-1.5 py-0.5 rounded text-[9px] tracking-wide">
                        {getEtapaNome(r.etapa)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pt-3 md:pt-0 border-t md:border-t-0 border-[#1E293B]/40 w-full md:w-auto">
                  {r.atrasada && (
                    <span className="text-[9px] font-mono font-black uppercase text-rose-400 bg-rose-500/10 px-2 py-1 rounded border border-rose-500/20 flex items-center gap-1">
                      <AlertCircle size={12} /> Atrasado de Estudo
                    </span>
                  )}
                  {r.paraHoje && (
                    <span className="text-[9px] font-mono font-black uppercase text-[#C5A059] bg-[#C5A059]/10 px-2 py-1 rounded border border-[#C5A059]/30 flex items-center gap-1">
                      ⭐ Fazer Hoje
                    </span>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleRealizarRevisao(r.id)}
                      className="min-h-[40px] px-3.5 sm:px-4 py-2 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black rounded text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 touch-manipulation"
                    >
                      <CheckCircle2 size={14} /> Marcar como Feita
                    </button>
                    <button
                      onClick={() => handleExcluirRevisao(r.id)}
                      className="min-h-[40px] px-3 py-2 bg-[#1E293B] hover:bg-rose-950/40 text-[#94A3B8] hover:text-rose-400 border border-[#2D3748] hover:border-rose-500/40 rounded text-xs transition-colors cursor-pointer active:scale-95 touch-manipulation flex items-center justify-center font-medium"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-[#0F172A] border border-[#1E293B] rounded p-10 text-center text-slate-400 space-y-3" id="no-pending-revisions">
              <CheckCircle size={36} className="text-[#C5A059] mx-auto animate-pulse" />
              <p className="font-semibold text-white">Nenhuma revisão pendente para hoje!</p>
              <p className="text-xs text-[#94A3B8] leading-relaxed max-w-sm mx-auto">Sua mente está limpa e no ápice do aprendizado. Retorne ao Ciclo de Estudos e feche mais matérias do edital do Estratégia TCU!</p>
            </div>
          )
        )}

        {/* TAB FUTURAS */}
        {tabAtiva === 'futuras' && (
          futuras.length > 0 ? (
            futuras.map(r => (
              <div 
                key={r.id}
                className="bg-[#0F172A] border border-[#1E293B] p-5 rounded shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all hover:border-[#C5A059]/30"
              >
                <div className="flex items-start space-x-4">
                  <div className="p-2.5 bg-[#0C0E12] border border-[#1E293B] text-[#64748B] rounded">
                    <Calendar size={22} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-mono font-black uppercase px-1.5 py-0.5 rounded text-black" style={{ backgroundColor: r.materiaCor }}>
                        {r.materiaSigla}
                      </span>
                      <span className="text-xs font-bold text-[#94A3B8]">{r.materiaNome}</span>
                    </div>

                    <h4 className="text-sm font-bold text-white mt-1.5 font-sans leading-normal">{r.titulo}</h4>
                    
                    <div className="flex items-center gap-3 text-[10px] text-[#64748B] mt-1.5">
                      <span className="font-mono flex items-center gap-1 text-[#94A3B8]">
                        <Clock size={11} /> Agendada para: {new Date(r.dataRevisaoAlvo).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                      </span>
                      <span>•</span>
                      <span className="bg-[#1E293B] text-[#94A3B8] border border-[#2D3748] font-mono font-bold px-1.5 py-0.5 rounded text-[9px] tracking-wide">
                        {getEtapaNome(r.etapa)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end space-x-2 pt-3 md:pt-0 border-t md:border-t-0 border-[#1E293B]/45">
                  <button
                    onClick={() => handleRealizarRevisao(r.id)}
                    className="min-h-[38px] px-3.5 py-1.5 bg-[#1E293B] hover:bg-[#1E293B]/80 text-[#C5A059] border border-[#2D3748] rounded text-xs font-semibold cursor-pointer active:scale-95 touch-manipulation flex items-center justify-center"
                  >
                    Adiantar
                  </button>
                  <button
                    onClick={() => handleExcluirRevisao(r.id)}
                    className="min-h-[38px] px-3 py-1.5 bg-[#1E293B]/40 hover:bg-rose-950/30 text-[#64748B] hover:text-rose-400 border border-[#2D3748]/50 rounded text-xs transition-colors cursor-pointer active:scale-95 touch-manipulation flex items-center justify-center"
                  >
                    Remover
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-[#0F172A] border border-[#1E293B] rounded p-10 text-center text-[#64748B]" id="no-future-revisions">
              <Calendar size={32} className="text-[#1E293B] mx-auto mb-2" />
              <p className="font-semibold text-white">Nenhuma revisão futura agendada no momento.</p>
              <p className="text-xs text-[#94A3B8]">Ative novas revisões após concluir aulas de teoria.</p>
            </div>
          )
        )}

        {/* TAB CONCLUIDAS */}
        {tabAtiva === 'concluidas' && (
          concluidas.length > 0 ? (
            concluidas.map(r => (
              <div 
                key={r.id}
                className="bg-[#0F172A]/50 border border-[#1E293B] p-5 rounded flex flex-col md:flex-row md:items-center justify-between gap-4 opacity-60"
              >
                <div className="flex items-start space-x-4">
                  <div className="p-2.5 bg-[#0C0E12] border border-[#1E293B] text-emerald-400 rounded">
                    <CheckCircle2 size={22} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-mono font-black uppercase px-1.5 py-0.5 rounded text-black" style={{ backgroundColor: r.materiaCor }}>
                        {r.materiaSigla}
                      </span>
                      <span className="text-xs font-bold text-[#94A3B8]">{r.materiaNome}</span>
                    </div>

                    <h4 className="text-sm font-bold text-[#94A3B8] line-through mt-1.5 font-sans leading-normal">{r.titulo}</h4>
                    <p className="text-[9px] text-emerald-400 font-semibold font-mono mt-1">Assunto memorizado e blindado contra o esquecimento!</p>
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  <button
                    onClick={() => handleExcluirRevisao(r.id)}
                    className="min-h-[38px] px-3.5 py-2 bg-[#1E293B]/40 hover:bg-rose-950/20 text-[#64748B] hover:text-rose-400 border border-[#1E293B] rounded text-xs cursor-pointer transition-colors active:scale-95 touch-manipulation flex items-center justify-center font-medium"
                    title="Remover do histórico"
                  >
                    Excluir registro
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-[#0F172A] border border-[#1E293B] rounded p-10 text-center text-[#64748B]" id="no-completed-revisions">
              <p className="font-semibold text-white">Nenhum registro de revisão concluída.</p>
              <p className="text-xs text-[#94A3B8]">Suas revisões concluídas metódicas aparecerão listadas aqui eletronicamente.</p>
            </div>
          )
        )}

      </div>

      {/* MODAL ÁGIL DE CONFIRMAÇÃO DA REVISÃO COM TELEMETRIA */}
      {revisaoModalConclusao && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0F172A] border border-[#C5A059]/40 rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between border-b border-[#1E293B] pb-3">
              <div>
                <h3 className="text-sm font-bold font-mono text-white flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-[#C5A059]" />
                  Concluir Etapa de Revisão
                </h3>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">
                  Gera log de estudo no histórico para contabilizar suas horas
                </p>
              </div>
              <button
                onClick={() => setRevisaoModalConclusao(null)}
                className="text-[#64748B] hover:text-white p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[#1E293B] transition-colors cursor-pointer touch-manipulation active:scale-95"
                title="Fechar"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#0C0E12] border border-[#1E293B] p-3 rounded text-xs space-y-1">
              <span className="text-[10px] font-mono text-[#C5A059] font-bold block">
                {getEtapaNome(revisaoModalConclusao.etapa)}
              </span>
              <p className="font-semibold text-white">{revisaoModalConclusao.titulo}</p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] text-[#94A3B8] font-mono block mb-1">
                  Duração da Revisão (Minutos):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="180"
                    value={duracaoMinutosRevisao}
                    onChange={e => setDuracaoMinutosRevisao(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-24 p-2 bg-[#0C0E12] border border-[#1E293B] rounded-lg font-mono font-bold text-white text-center focus:border-[#C5A059] outline-none text-base sm:text-xs min-h-[38px]"
                  />
                  <div className="flex gap-1.5">
                    {[10, 15, 20, 30].map(mins => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDuracaoMinutosRevisao(mins)}
                        className={`px-3 py-1.5 min-h-[36px] text-xs rounded-lg border font-mono transition-all cursor-pointer touch-manipulation active:scale-95 flex items-center justify-center ${
                          duracaoMinutosRevisao === mins
                            ? 'bg-[#C5A059] text-black border-[#C5A059] font-bold shadow'
                            : 'bg-[#1E293B]/60 text-[#94A3B8] border-[#1E293B] hover:border-[#C5A059]/40'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-[#94A3B8] block mb-1 font-mono">Questões</label>
                  <input
                    type="number"
                    min="0"
                    value={questoesResolvidasRev}
                    onChange={e => {
                      const val = Math.max(0, parseInt(e.target.value) || 0);
                      setQuestoesResolvidasRev(val);
                      const safeAcertos = Math.min(val, questoesAcertadasRev);
                      setQuestoesAcertadasRev(safeAcertos);
                      setQuestoesErradasRev(Math.max(0, val - safeAcertos));
                    }}
                    className="w-full p-2 min-h-[38px] bg-[#0C0E12] border border-[#1E293B] rounded-lg text-center text-base sm:text-xs font-mono font-bold text-white focus:border-[#C5A059] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-emerald-400 block mb-1 font-mono">Acertos</label>
                  <input
                    type="number"
                    min="0"
                    max={questoesResolvidasRev}
                    value={questoesAcertadasRev}
                    onChange={e => {
                      const val = Math.max(0, parseInt(e.target.value) || 0);
                      const safeAcertos = Math.min(questoesResolvidasRev, val);
                      setQuestoesAcertadasRev(safeAcertos);
                      setQuestoesErradasRev(Math.max(0, questoesResolvidasRev - safeAcertos));
                    }}
                    className="w-full p-2 min-h-[38px] bg-[#0C0E12] border border-[#1E293B] rounded-lg text-center text-base sm:text-xs font-mono font-bold text-emerald-400 focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-rose-400 block mb-1 font-mono">Erros</label>
                  <input
                    type="number"
                    min="0"
                    value={questoesErradasRev}
                    onChange={e => {
                      const val = Math.max(0, parseInt(e.target.value) || 0);
                      setQuestoesErradasRev(val);
                      if (questoesResolvidasRev < questoesAcertadasRev + val) {
                        setQuestoesResolvidasRev(questoesAcertadasRev + val);
                      }
                    }}
                    className="w-full p-2 min-h-[38px] bg-[#0C0E12] border border-[#1E293B] rounded-lg text-center text-base sm:text-xs font-mono font-bold text-rose-400 focus:border-rose-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] text-[#94A3B8] block mb-1 font-mono">Observações (Opcional):</label>
                <input
                  type="text"
                  value={observacoesRevisao}
                  onChange={e => setObservacoesRevisao(e.target.value)}
                  placeholder="Ex: Revisados pontos de fixação e mnemônicos"
                  className="w-full p-2.5 min-h-[38px] bg-[#0C0E12] border border-[#1E293B] rounded-lg text-base sm:text-xs text-white focus:border-[#C5A059] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[#1E293B]">
              <button
                type="button"
                onClick={() => setRevisaoModalConclusao(null)}
                className="flex-1 py-2 bg-[#1E293B] hover:bg-[#1E293B]/80 text-[#94A3B8] rounded text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  concluirRevisaoComTelemetria(revisaoModalConclusao, duracaoMinutosRevisao, {
                    questoesResolvidas: questoesResolvidasRev,
                    questoesAcertadas: questoesAcertadasRev,
                    questoesErradas: questoesErradasRev,
                    comentarios: observacoesRevisao
                  });
                }}
                className="flex-1 py-2 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black font-bold rounded text-xs transition-colors cursor-pointer shadow-md"
              >
                Confirmar & Salvar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
