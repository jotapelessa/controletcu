import React, { useState, useEffect } from 'react';
import { Materia, Aula, StatusAula, LogSessao } from '../types';
import { Search, ChevronDown, ChevronUp, Save, Clock, HelpCircle, Check, Play, BookOpen, Layers, Link as LinkIcon, Download, AlertTriangle, Sparkles, FileText, Calendar, DollarSign, Award, RefreshCcw, Trash2, ArrowLeft, CheckCircle, Tag, Edit3, Plus, GraduationCap } from 'lucide-react';
import { supabase } from '../lib/supabase';
import ModalIndexacaoAulas from './ModalIndexacaoAulas';
import ModalEditarTopicosAula from './ModalEditarTopicosAula';
import { alternarTopicoAula, calcularDeltaEdicaoAula } from '../utils/aulaUtils';
import { obterMetricasReconciliadasAula } from '../utils/metricasConsolidadas';
import { casarMateriaLog, isLogTcuLocal } from '../utils/historicoMerger';

interface CursosProps {
  materias: Materia[];
  onAtualizarAula: (materiaId: string, aulaAtualizada: Aula) => void;
  onSalvarMaterias: (novasMaterias: Materia[]) => Promise<boolean | void> | void;
  materiaInicialAbertaId?: string;
  historico?: LogSessao[];
  onAdicionarLog?: (novoItem: any) => void;
}

export default function CursosEstrategia({ materias, onAtualizarAula, onSalvarMaterias, materiaInicialAbertaId, historico = [], onAdicionarLog }: CursosProps) {
  const [pesquisa, setPesquisa] = useState('');
  const [materiaFiltro, setMateriaFiltro] = useState<string>('todos');
  const [abertosMaterias, setAbertosMaterias] = useState<{ [key: string]: boolean }>({
    'controle_externo': true, // default open
    'afo_dir_financeiro': true
  });

  // Estados do Modo Seleção / Gerenciamento de Aulas
  const [modoSelecaoMaterias, setModoSelecaoMaterias] = useState<{ [key: string]: boolean }>({});
  const [aulasSelecionadas, setAulasSelecionadas] = useState<Set<string>>(new Set());

  // Estados de Indexação e Detalhamento de Tópicos
  const [materiaParaIndexar, setMateriaParaIndexar] = useState<Materia | null>(null);
  const [professorInicialIndexacao, setProfessorInicialIndexacao] = useState<string | undefined>(undefined);
  const [aulaParaEditarTopicos, setAulaParaEditarTopicos] = useState<{ materia: Materia; aula: Aula } | null>(null);
  const [topicosAbertos, setTopicosAbertos] = useState<{ [aulaId: string]: boolean }>({});
  const [filtroProfessorPorMateria, setFiltroProfessorPorMateria] = useState<{ [materiaId: string]: string }>({});
  const [mostrarMapaMaterias, setMostrarMapaMaterias] = useState(false);

  const toggleTopicosAula = (aulaId: string) => {
    setTopicosAbertos(prev => ({
      ...prev,
      [aulaId]: !prev[aulaId]
    }));
  };

  const toggleTopicoConcluido = (materiaId: string, aula: Aula, topicoId: string) => {
    const aulaAtualizada = alternarTopicoAula(aula, topicoId);
    onAtualizarAula(materiaId, aulaAtualizada);
  };

  const handleSalvarAulasIndexadas = async (materiaId: string, aulasAtualizadas: Aula[], gradeCustomizada?: boolean): Promise<boolean> => {
    const novasMaterias = materias.map(m => {
      if (m.id === materiaId) {
        return {
          ...m,
          aulas: aulasAtualizadas,
          ...(gradeCustomizada ? { gradeCustomizada: true } : {})
        };
      }
      return m;
    });
    const res = await onSalvarMaterias(novasMaterias);
    return res !== false;
  };

  // Editor Inline de Aula
  const [aulaEmEdicao, setAulaEmEdicao] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<StatusAula>(StatusAula.NaoIniciado);
  const [editQuestoes, setEditQuestoes] = useState(0);
  const [editAcertos, setEditAcertos] = useState(0);
  const [editErradas, setEditErradas] = useState(0);
  const [editHoras, setEditHoras] = useState(0);
  const [avisoReducaoHistorico, setAvisoReducaoHistorico] = useState<string | null>(null);

  useEffect(() => {
    if (!avisoReducaoHistorico) return;
    const timer = setTimeout(() => setAvisoReducaoHistorico(null), 8000);
    return () => clearTimeout(timer);
  }, [avisoReducaoHistorico]);

  // Importador por Link
  const [showImport, setShowImport] = useState(false);
  const [urlImportacao, setUrlImportacao] = useState('');
  const [importando, setImportando] = useState(false);
  const [importErro, setImportErro] = useState('');
  const [importSucesso, setImportSucesso] = useState('');

  const toggleSelecionarAula = (aulaId: string) => {
    setAulasSelecionadas(prev => {
      const next = new Set(prev);
      if (next.has(aulaId)) {
        next.delete(aulaId);
      } else {
        next.add(aulaId);
      }
      return next;
    });
  };

  const excluirAulasSelecionadas = (materiaId: string) => {
    const materia = materias.find(m => m.id === materiaId);
    if (!materia) return;

    const selecionadasDaMateria = materia.aulas.filter(a => aulasSelecionadas.has(a.id));
    if (selecionadasDaMateria.length === 0) {
      alert('Nenhuma aula selecionada para exclusão.');
      return;
    }

    const confirmacao = window.confirm(
      `Tem certeza que deseja excluir as ${selecionadasDaMateria.length} aulas selecionadas de "${materia.nome}"? Esta ação não pode ser desfeita.`
    );

    if (confirmacao) {
      const aulasRestantes = materia.aulas.filter(a => !aulasSelecionadas.has(a.id));
      
      const novasMaterias = materias.map(m => {
        if (m.id === materiaId) {
          return {
            ...m,
            aulas: aulasRestantes
          };
        }
        return m;
      });

      onSalvarMaterias(novasMaterias);

      // Limpar seleção
      setAulasSelecionadas(prev => {
        const next = new Set(prev);
        selecionadasDaMateria.forEach(a => next.delete(a.id));
        return next;
      });

      // Sair do modo seleção para esta matéria
      setModoSelecaoMaterias(prev => ({
        ...prev,
        [materiaId]: false
      }));
    }
  };

  const importarAulas = async () => {
    if (!urlImportacao || !materiaFiltro || materiaFiltro === 'todos') {
      setImportErro('Por favor, selecione uma Matéria específica no filtro abaixo antes de importar.');
      return;
    }
    setImportando(true);
    setImportErro('');
    setImportSucesso('');
    try {
      const response = await fetch('/api/scraper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlImportacao })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erro na importação');
      if (!data.sucesso || data.aulas.length === 0) {
        throw new Error('Nenhuma aula encontrada. O site pode estar bloqueando a extração ou o link não contém as aulas listadas.');
      }
      
      const materiaSelecionada = materias.find(m => m.id === materiaFiltro);
      if (!materiaSelecionada) throw new Error('Matéria não encontrada');

      // Mesclar aulas novas, preservando status/horas de aulas existentes pelo número
      const aulasNovas: Aula[] = data.aulas.map((aulaExt: any) => {
        const idAula = `${materiaSelecionada.sigla}_${aulaExt.numero.toString().padStart(2, '0')}`;
        const aulaExistente = materiaSelecionada.aulas.find(a => a.numero === aulaExt.numero);
        return aulaExistente 
          ? { ...aulaExistente, titulo: aulaExt.titulo } 
          : {
              id: idAula,
              numero: aulaExt.numero,
              titulo: aulaExt.titulo,
              status: StatusAula.NaoIniciado,
              questoesResolvidas: 0,
              questoesAcertadas: 0,
              questoesErradas: 0,
              horasEstudadas: 0
            };
      });

      // Atualizar reativamente
      const novasMaterias = materias.map(m => {
        if (m.id === materiaFiltro) {
          return {
            ...m,
            aulas: aulasNovas
          };
        }
        return m;
      });

      onSalvarMaterias(novasMaterias);
      
      setImportSucesso(`Importação concluída! Foram extraídas ${aulasNovas.length} aulas.`);
      setUrlImportacao('');
    } catch (err: any) {
      setImportErro(err.message);
    } finally {
      setImportando(false);
    }
  };



  useEffect(() => {
    if (materiaInicialAbertaId) {
      setAbertosMaterias(prev => ({
        ...prev,
        [materiaInicialAbertaId]: true
      }));
      setMateriaFiltro('todos');
    }
  }, [materiaInicialAbertaId]);

  const toggleMateria = (materiaId: string) => {
    setAbertosMaterias(prev => ({
      ...prev,
      [materiaId]: !prev[materiaId]
    }));
  };

  const iniciarEdicao = (materiaId: string, aula: Aula) => {
    const originalMateria = materias.find(m => m.id === materiaId);
    const logsMateria = (historico || []).filter(
      h => isLogTcuLocal(h) && (originalMateria ? casarMateriaLog(originalMateria, h.materiaId) : h.materiaId === materiaId)
    );
    const reconc = obterMetricasReconciliadasAula(aula, logsMateria);
    setAulaEmEdicao(`${materiaId}_${aula.id}`);
    setEditStatus(aula.status);
    setEditQuestoes(reconc.questoesResolvidas);
    setEditAcertos(reconc.questoesAcertadas);
    setEditErradas(reconc.questoesErradas);
    setEditHoras(reconc.horasEstudadas);
  };

  const salvarEdicao = (materiaId: string, aulaId: string) => {
    const originalMateria = materias.find(m => m.id === materiaId);
    if (!originalMateria) return;
    const originalAula = originalMateria.aulas.find(a => a.id === aulaId);
    if (!originalAula) return;

    // AUD-08 & AUD-N04: Avisa quando o usuário reduz abaixo do histórico ou altera acertos de sessões já registradas
    const logsDaAula = (historico || []).filter(
      h => isLogTcuLocal(h) && casarMateriaLog(originalMateria, h.materiaId) && h.aulaId === aulaId
    );
    const reconc = obterMetricasReconciliadasAula(originalAula, logsDaAula);
    const horasAcumuladasHistorico = logsDaAula.reduce(
      (acc, l) => acc + Math.max(0, l.duracaoMinutos || 0) / 60,
      0
    );
    const questoesAcumuladasHistorico = logsDaAula.reduce((acc, l) => {
      const ac = Math.max(0, l.questoesAcertadas || 0);
      const er = Math.max(0, l.questoesErradas || 0);
      const res = Math.max(0, l.questoesResolvidas || 0);
      return acc + (ac + er > 0 ? ac + er : res);
    }, 0);

    const reduziuHorasAbaixoHistorico =
      horasAcumuladasHistorico > 0 && editHoras < Number(horasAcumuladasHistorico.toFixed(2)) - 0.001;
    const reduziuQuestoesAbaixoHistorico =
      questoesAcumuladasHistorico > 0 && editQuestoes < questoesAcumuladasHistorico;

    const deltaQInput = Math.max(0, editQuestoes - reconc.questoesResolvidas);
    const deltaAcertosInput = editAcertos - reconc.questoesAcertadas;
    const alterouAcertosSemNovasQuestoes =
      logsDaAula.length > 0 && (deltaAcertosInput > deltaQInput || deltaAcertosInput < 0);

    if (reduziuHorasAbaixoHistorico || reduziuQuestoesAbaixoHistorico || alterouAcertosSemNovasQuestoes) {
      setAvisoReducaoHistorico(
        alterouAcertosSemNovasQuestoes && !reduziuHorasAbaixoHistorico && !reduziuQuestoesAbaixoHistorico
          ? 'Para corrigir acertos/erros de sessões já registradas sem adicionar novas questões no mesmo lote, edite os registros no Histórico de Logs.'
          : `As métricas consolidadas seguem o histórico de sessões (${horasAcumuladasHistorico.toFixed(2)}h e ${questoesAcumuladasHistorico} questões registradas). Para reduzir esses valores ou ajustar acertos já gravados, edite os registros no Histórico de Logs.`
      );
    }

    const aulaBaseReconciliada: Aula = {
      ...originalAula,
      horasEstudadas: reconc.horasEstudadas,
      questoesResolvidas: reconc.questoesResolvidas,
      questoesAcertadas: reconc.questoesAcertadas,
      questoesErradas: reconc.questoesErradas
    };

    const { aulaAtualizada, logGerado } = calcularDeltaEdicaoAula(
      materiaId,
      aulaBaseReconciliada,
      editHoras,
      editQuestoes,
      editAcertos,
      editStatus
    );

    if (onAdicionarLog && logGerado) {
      onAdicionarLog({
        log: logGerado,
        aulaUpdate: {
          materiaId,
          aulaId,
          status: editStatus,
          progressoPercentual: aulaAtualizada.progressoPercentual
        }
      });
    } else {
      onAtualizarAula(materiaId, aulaAtualizada);
    }
    setAulaEmEdicao(null);
  };

  const handleAcertosChange = (val: number) => {
    const ac = Math.max(0, val);
    setEditAcertos(ac);
    setEditQuestoes(ac + editErradas);
  };

  const handleErradasChange = (val: number) => {
    const er = Math.max(0, val);
    setEditErradas(er);
    setEditQuestoes(editAcertos + er);
  };

  const handleQuestoesChange = (val: number) => {
    const res = Math.max(0, val);
    setEditQuestoes(res);
    if (res >= editAcertos) {
      setEditErradas(res - editAcertos);
    } else {
      setEditAcertos(res);
      setEditErradas(0);
    }
  };

  // Filtrar Matérias e Aulas
  const materiasFiltradas = materias.filter(m => {
    if (materiaFiltro !== 'todos' && m.id !== materiaFiltro) return false;
    return true;
  }).map(m => {
    const termo = pesquisa.trim().toLowerCase();
    if (!termo) return m;

    // Filtrar aulas se houver termo de pesquisa (título, número, tags ou subtópicos)
    const aulasFiltradas = m.aulas.filter(a => {
      const matchTitulo = a.titulo.toLowerCase().includes(termo);
      const matchNumero = `aula ${a.numero}`.includes(termo);
      const matchTags = a.tags && a.tags.some(tag => tag.toLowerCase().includes(termo));
      const matchTopicos = a.topicos && a.topicos.some(topico => 
        topico.titulo.toLowerCase().includes(termo) ||
        (topico.tags && topico.tags.some(tag => tag.toLowerCase().includes(termo)))
      );
      return matchTitulo || matchNumero || matchTags || matchTopicos;
    });

    return {
      ...m,
      aulas: aulasFiltradas
    };
  }).filter(m => m.aulas.length > 0);

  const getStatusColor = (status: StatusAula) => {
    switch (status) {
      case StatusAula.NaoIniciado:
        return 'bg-[#1E293B]/50 text-[#64748B] border border-[#1E293B]';
      case StatusAula.LendoPDF:
        return 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
      case StatusAula.AssistindoVideo:
        return 'bg-sky-500/10 text-sky-450 border border-sky-500/20';
      case StatusAula.Revisando:
        return 'bg-purple-500/10 text-purple-400 border border-purple-500/20';
      case StatusAula.Concluido:
        return 'bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30';
      default:
        return 'bg-[#1E293B]/50 text-[#64748B] border border-[#1E293B]';
    }
  };

  return (
    <div className="space-y-6" id="cursos-estrategia-root">
      
      {/* Botões para mostrar Importador e Indexação */}
      <div className="flex flex-col sm:flex-row justify-end gap-2 w-full">
        {materiaFiltro !== 'todos' && (
          <button 
            onClick={() => {
              const sel = materias.find(m => m.id === materiaFiltro);
              if (sel) setMateriaParaIndexar(sel);
            }}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 sm:py-1.5 border rounded text-xs font-semibold bg-[#1E293B] hover:bg-[#1E293B]/80 border-[#C5A059]/50 text-[#C5A059] transition-all cursor-pointer shadow-sm active:scale-95 touch-manipulation min-h-[42px] sm:min-h-0"
          >
            <Sparkles size={14} className="text-[#C5A059]" /> Indexar Conteúdo das Aulas
          </button>
        )}
        <button 
          onClick={() => {
            setShowImport(!showImport);
          }}
          className={`flex items-center justify-center gap-2 px-3.5 py-2.5 sm:py-1.5 border rounded text-xs font-semibold transition-all cursor-pointer active:scale-95 touch-manipulation min-h-[42px] sm:min-h-0 ${showImport ? 'bg-blue-600 text-white border-blue-600' : 'bg-[#1E293B] hover:bg-[#1E293B]/80 border-[#2D3748] text-[#94A3B8]'}`}
        >
          <LinkIcon size={14} /> Importar Curso por Link
        </button>
      </div>


      {/* Painel do Importador por Link */}
      {showImport && (
        <div className="bg-[#0C0E12] border border-[#C5A059]/40 rounded p-4 animate-scale-up space-y-3 shadow-lg">
          <div className="flex items-start gap-2 text-[#C5A059]">
            <Download size={16} className="mt-0.5" />
            <div>
              <h4 className="text-sm font-bold">Importador de Aulas (Estratégia)</h4>
              <p className="text-xs text-[#94A3B8] leading-relaxed mt-1">
                Selecione uma matéria no filtro abaixo, cole o link público do curso do Estratégia e extraia o edital automaticamente.
              </p>
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-2">
            <input 
              type="text" 
              placeholder="Ex: https://www.estrategiaconcursos.com.br/curso/..."
              value={urlImportacao}
              onChange={e => setUrlImportacao(e.target.value)}
              className="flex-1 bg-[#1E293B] border border-[#2D3748] rounded p-2 text-xs text-white outline-none focus:border-[#C5A059]"
              disabled={importando}
            />
            <button 
              onClick={importarAulas}
              disabled={importando || !urlImportacao}
              className="px-4 py-2 bg-[#C5A059] hover:bg-[#C5A059]/90 disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold text-xs rounded transition-all cursor-pointer whitespace-nowrap"
            >
              {importando ? 'Extraindo...' : 'Importar Aulas'}
            </button>
          </div>
          
          {importErro && (
            <div className="flex items-center gap-2 text-rose-400 text-xs bg-rose-500/10 p-2 rounded">
              <AlertTriangle size={14} /> {importErro}
            </div>
          )}
          {importSucesso && (
            <div className="flex items-center gap-2 text-emerald-400 text-xs bg-emerald-500/10 p-2 rounded">
              <Check size={14} /> {importSucesso}
            </div>
          )}
        </div>
      )}

      {/* Barra de Ações - Filtros e Pesquisa */}
      <div className="bg-[#0F172A] border border-[#1E293B] rounded p-3.5 sm:p-4 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between" id="courses-filter-toolbar">
        
        {/* Pesquisa Livre de Assuntos */}
        <div className="relative w-full lg:max-w-md" id="course-search-container">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
          <input 
            type="text"
            placeholder="Pesquisar por assunto, aula ou professor..."
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            className="w-full bg-[#0C0E12] border border-[#1E293B] rounded py-2 pl-10 pr-4 text-base sm:text-sm text-[#E2E8F0] outline-none focus:border-[#C5A059] font-sans transition-colors"
          />
        </div>

        {/* Filtro Dropdown por Matéria Principal + Botão Painel de Matérias */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto" id="course-dropdown-filtering">
          <div className="flex items-center space-x-2 flex-1 sm:flex-initial">
            <Layers size={16} className="text-[#64748B] shrink-0" />
            <span className="text-xs font-semibold text-[#64748B] uppercase tracking-wider hidden sm:block">Matéria:</span>
            <select
              value={materiaFiltro}
              onChange={(e) => {
                setMateriaFiltro(e.target.value);
                if (e.target.value !== 'todos') {
                  setAbertosMaterias(prev => ({ ...prev, [e.target.value]: true }));
                }
              }}
              className="w-full sm:w-72 bg-[#0C0E12] border border-[#1E293B] rounded p-2 text-base sm:text-xs text-[#E2E8F0] outline-none focus:border-[#C5A059] font-bold font-sans transition-colors cursor-pointer"
            >
              <option value="todos">Todas as Disciplinas ({materias.length})</option>
              {materias.map(m => {
                const conc = m.aulas.filter(a => a.status === StatusAula.Concluido).length;
                return (
                  <option key={m.id} value={m.id} className="bg-[#0F172A]">
                    [{m.sigla}] {m.nome} ({conc}/{m.aulas.length})
                  </option>
                );
              })}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setMostrarMapaMaterias(prev => !prev)}
            className={`min-h-[38px] sm:min-h-[34px] px-3 py-1.5 rounded border text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 ${
              mostrarMapaMaterias
                ? 'bg-[#C5A059]/15 border-[#C5A059] text-[#C5A059]'
                : 'bg-[#1E293B] border-[#2D3748] text-[#94A3B8] hover:text-white'
            }`}
          >
            <BookOpen size={14} />
            <span>{mostrarMapaMaterias ? 'Ocultar Mapa (17)' : 'Mapa das 17 Matérias'}</span>
            {mostrarMapaMaterias ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

      </div>

      {/* Mapa Opcional Recolhível das 17 Disciplinas (Nome Completo + Progresso + Professor) */}
      {mostrarMapaMaterias && (
        <div
          className="bg-[#0F172A]/80 border border-[#1E293B] rounded-lg p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 animate-fade-in"
          id="courses-subject-tabs"
        >
          <button
            type="button"
            onClick={() => {
              setMateriaFiltro('todos');
              setMostrarMapaMaterias(false);
            }}
            className={`sm:col-span-2 lg:col-span-3 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 border ${
              materiaFiltro === 'todos'
                ? 'bg-[#C5A059] text-black border-[#C5A059] shadow-md'
                : 'bg-[#0C0E12] text-[#94A3B8] hover:text-white border-[#1E293B]'
            }`}
          >
            <Layers size={14} />
            Exibir Todas as Disciplinas ({materias.length})
          </button>
          {materias.map(m => {
            const isAtivo = materiaFiltro === m.id;
            const concluidas = m.aulas.filter(a => a.status === StatusAula.Concluido).length;
            const pct = m.aulas.length > 0 ? Math.round((concluidas / m.aulas.length) * 100) : 0;
            const profs = Array.from(new Set(m.aulas.map(a => a.professor).filter(Boolean))) as string[];
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMateriaFiltro(m.id);
                  setAbertosMaterias(prev => ({ ...prev, [m.id]: true }));
                  setMostrarMapaMaterias(false);
                }}
                className={`p-3 rounded-lg text-left transition-all cursor-pointer border flex flex-col gap-1.5 ${
                  isAtivo
                    ? 'bg-[#C5A059]/10 border-[#C5A059] shadow-sm'
                    : 'bg-[#0C0E12] border-[#1E293B] hover:border-[#334155] hover:bg-[#1E293B]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-black font-mono px-1.5 py-0.5 rounded text-black shrink-0" style={{ backgroundColor: m.cor }}>
                      {m.sigla}
                    </span>
                    <span className="text-xs font-semibold text-white truncate">{m.nome}</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#94A3B8] shrink-0">
                    {concluidas}/{m.aulas.length}
                  </span>
                </div>
                <div className="w-full h-1 bg-[#1E293B] rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: m.cor }} />
                </div>
                <div className="text-[10px] text-[#64748B] truncate flex items-center gap-1">
                  <GraduationCap size={11} className="text-[#C5A059] shrink-0" />
                  <span className="truncate">{profs.length > 0 ? profs.join(' • ') : 'Professor não definido'}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Accordions de matérias */}
      <div className="space-y-4" id="courses-accordion-list">
        {materiasFiltradas.length > 0 ? (
          materiasFiltradas.map(m => {
            const aberto = abertosMaterias[m.id] !== false;
            const professoresNaMateria = Array.from(new Set(m.aulas.map(a => a.professor).filter(Boolean))) as string[];
            const profAtivo = filtroProfessorPorMateria[m.id];
            const aulasExibidas = m.aulas.filter(a => {
              if (profAtivo && profAtivo !== 'todos') {
                return a.professor === profAtivo;
              }
              return true;
            });
            // ACH-F6-04 & ACH-F6-08: Aplica guarda de tópicos parciais e reflete o professor filtrado no cabeçalho
            const isAulaConcluidaEfetiva = (a: Aula) => {
              const temTopicosParciaisPendentes = Boolean(
                a.topicos &&
                a.topicos.length > 0 &&
                a.topicos.some(t => t.concluido) &&
                a.topicos.some(t => !t.concluido)
              );
              return a.status === StatusAula.Concluido && !temTopicosParciaisPendentes;
            };
            const aulasConcluidas = aulasExibidas.filter(isAulaConcluidaEfetiva).length;
            const totalAulasExibidas = aulasExibidas.length;
            const percConcluido = totalAulasExibidas > 0 ? Math.round((aulasConcluidas / totalAulasExibidas) * 100) : 0;

            return (
              <div 
                key={m.id}
                className="bg-[#0F172A] border border-[#1E293B] rounded shadow-sm overflow-hidden animate-editorial-node"
              >
                {/* Accordion Cabeçalho */}
                <div 
                  onClick={() => toggleMateria(m.id)}
                  className="p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-[#1E293B]/20 transition-colors select-none border-b border-[#1E293B]/50"
                  style={{ borderLeft: `4px solid ${m.cor}` }}
                >
                  <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
                    <span className="text-xs font-black uppercase text-black px-2 py-1.5 rounded tracking-wide font-mono shadow-sm shrink-0" style={{ backgroundColor: m.cor }}>
                      {m.sigla}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-display font-medium text-white truncate">{m.nome}</h3>
                      <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-[#94A3B8] mt-0.5 sm:mt-1">
                        <span>Aulas concluídas: <strong className="text-white">{aulasConcluidas}/{totalAulasExibidas}</strong></span>
                        <span className="hidden sm:inline">•</span>
                        <span className="font-semibold" style={{ color: m.cor }}>{percConcluido}% concluído</span>
                        <span className="hidden sm:inline">•</span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#CBD5E1] bg-[#1E293B]/70 border border-[#2D3748] px-2 py-0.5 rounded">
                          <GraduationCap size={12} className="text-[#C5A059] shrink-0" />
                          <span className="truncate max-w-[260px] sm:max-w-[380px]">
                            {professoresNaMateria.length > 0 ? professoresNaMateria.join(' • ') : 'Professor não definido (Indexar)'}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 justify-end sm:space-x-3 w-full sm:w-auto shrink-0">
                    {/* Botão Indexar Aulas */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMateriaParaIndexar(m);
                        setProfessorInicialIndexacao(filtroProfessorPorMateria[m.id]);
                      }}
                      className="min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded text-xs sm:text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer border bg-[#1E293B] border-[#2D3748] text-[#C5A059] hover:bg-[#C5A059]/10 hover:border-[#C5A059]/40 shadow-sm shrink-0 touch-manipulation active:scale-95"
                      title="Indexar e detalhar sumários das aulas com IA ou NotebookLM"
                    >
                      <Sparkles size={11} className="text-[#C5A059]" />
                      Indexar Conteúdo
                    </button>

                    {/* Botão Gerenciar Aulas */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        // Se não estiver aberto, abre o accordion ao gerenciar
                        if (!aberto) {
                          toggleMateria(m.id);
                        }
                        setModoSelecaoMaterias(prev => ({
                          ...prev,
                          [m.id]: !prev[m.id]
                        }));
                      }}
                      className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded text-xs sm:text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer border shrink-0 touch-manipulation active:scale-95 ${
                        modoSelecaoMaterias[m.id]
                          ? 'bg-[#C5A059]/20 border-[#C5A059]/40 text-[#C5A059] hover:bg-[#C5A059]/30 shadow-inner'
                          : 'bg-[#1E293B] border-[#2D3748] text-[#94A3B8] hover:text-[#C5A059] hover:bg-[#1E293B]/80'
                      }`}
                    >
                      <Layers size={11} />
                      {modoSelecaoMaterias[m.id] ? 'Cancelar' : 'Gerenciar'}
                    </button>

                    {/* Barra de Progresso Interna */}
                    <div className="w-20 sm:w-24 bg-[#0C0E12] h-1.5 rounded-full overflow-hidden hidden sm:block">
                      <div className="h-full rounded-full" style={{ width: `${percConcluido}%`, backgroundColor: m.cor }} />
                    </div>
                    {aberto ? <ChevronUp className="text-[#64748B] shrink-0" /> : <ChevronDown className="text-[#64748B] shrink-0" />}
                  </div>
                </div>

                {/* Lista de Aulas e editor */}
                {aberto && (
                  <div className="divide-y divide-[#1E293B]/40 bg-[#0C0E12]/30 duration-300">
                    {/* Barra de Professor(es) da Matéria */}
                    {professoresNaMateria.length === 1 && (
                      <div className="px-4 py-2 bg-[#0C0E12]/80 border-b border-[#1E293B] flex items-center gap-2 text-xs">
                        <GraduationCap size={14} className="text-[#C5A059] shrink-0" />
                        <span className="text-[11px] font-mono text-[#94A3B8] uppercase tracking-wider">Docente:</span>
                        <span className="text-xs font-semibold text-white">{professoresNaMateria[0]}</span>
                      </div>
                    )}
                    {professoresNaMateria.length > 1 && (
                      <div className="px-4 py-2.5 bg-[#0C0E12]/90 border-b border-[#1E293B] flex items-center gap-2 overflow-x-auto whitespace-nowrap no-scrollbar py-1 px-1 touch-pan-x">
                        <span className="text-[11px] font-mono text-[#94A3B8] font-bold uppercase tracking-wider flex items-center gap-1.5 mr-1">
                          <GraduationCap size={14} className="text-[#C5A059]" /> Professor:
                        </span>
                        <button
                          type="button"
                          onClick={() => setFiltroProfessorPorMateria(prev => ({ ...prev, [m.id]: 'todos' }))}
                          className={`min-h-[34px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded text-xs font-semibold transition-all cursor-pointer touch-manipulation active:scale-95 ${
                            (!profAtivo || profAtivo === 'todos')
                              ? 'bg-[#C5A059] text-black shadow-sm font-bold'
                              : 'bg-[#1E293B] text-[#94A3B8] hover:text-white hover:bg-[#1E293B]/80 border border-[#2D3748]'
                          }`}
                        >
                          Todos ({m.aulas.length})
                        </button>
                        {professoresNaMateria.map(prof => {
                          const qtd = m.aulas.filter(a => a.professor === prof).length;
                          const isSelected = profAtivo === prof;
                          return (
                            <button
                              key={prof}
                              type="button"
                              onClick={() => setFiltroProfessorPorMateria(prev => ({ ...prev, [m.id]: prof }))}
                              className={`min-h-[34px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded text-xs font-semibold transition-all cursor-pointer touch-manipulation active:scale-95 ${
                                isSelected
                                  ? 'bg-[#C5A059] text-black shadow-sm font-bold'
                                  : 'bg-[#1E293B] text-[#94A3B8] hover:text-white hover:bg-[#1E293B]/80 border border-[#2D3748]'
                              }`}
                            >
                              {prof} ({qtd})
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Barra de Ações em Lote */}
                    {modoSelecaoMaterias[m.id] && (
                      <div className="p-3 bg-[#0F172A] border-b border-[#1E293B] flex flex-col md:flex-row gap-3 items-center justify-between animate-fade-in">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#94A3B8]">
                          <CheckCircle size={14} className="text-[#C5A059]" />
                          <span>
                            {m.aulas.filter(a => aulasSelecionadas.has(a.id)).length} de {m.aulas.length} aulas selecionadas
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2 justify-end w-full md:w-auto">
                          <button
                            type="button"
                            onClick={() => {
                              setAulasSelecionadas(prev => {
                                const next = new Set(prev);
                                m.aulas.forEach(a => next.add(a.id));
                                return next;
                              });
                            }}
                            className="min-h-[34px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 bg-[#1E293B] hover:bg-[#1E293B]/80 text-white border border-[#2D3748] rounded text-xs sm:text-[11px] font-bold transition-all cursor-pointer touch-manipulation active:scale-95"
                          >
                            Selecionar Tudo
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAulasSelecionadas(prev => {
                                const next = new Set(prev);
                                m.aulas.forEach(a => {
                                  if (next.has(a.id)) {
                                    next.delete(a.id);
                                  } else {
                                    next.add(a.id);
                                  }
                                });
                                return next;
                              });
                            }}
                            className="min-h-[34px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 bg-[#1E293B] hover:bg-[#1E293B]/80 text-white border border-[#2D3748] rounded text-xs sm:text-[11px] font-bold transition-all cursor-pointer touch-manipulation active:scale-95"
                          >
                            Inverter Seleção
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAulasSelecionadas(prev => {
                                const next = new Set(prev);
                                m.aulas.forEach(a => next.delete(a.id));
                                return next;
                              });
                            }}
                            className="min-h-[34px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 bg-[#1E293B] hover:bg-[#1E293B]/80 text-[#94A3B8] border border-[#2D3748] rounded text-xs sm:text-[11px] font-bold transition-all cursor-pointer touch-manipulation active:scale-95"
                          >
                            Limpar Seleção
                          </button>
                          <button
                            type="button"
                            onClick={() => excluirAulasSelecionadas(m.id)}
                            disabled={m.aulas.filter(a => aulasSelecionadas.has(a.id)).length === 0}
                            className="min-h-[34px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 disabled:hover:bg-rose-500/10 disabled:cursor-not-allowed text-rose-400 border border-rose-500/30 rounded text-xs sm:text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer touch-manipulation active:scale-95"
                          >
                            <Trash2 size={12} /> Excluir Selecionadas
                          </button>
                        </div>
                      </div>
                    )}

                    {aulasExibidas.map(a => {
                      const idEdicao = `${m.id}_${a.id}`;
                      const estaEditando = aulaEmEdicao === idEdicao;

                      return (
                        <div 
                          key={a.id} 
                          className={`p-4 transition-all ${
                            modoSelecaoMaterias[m.id]
                              ? aulasSelecionadas.has(a.id)
                                ? 'bg-[#C5A059]/10 hover:bg-[#C5A059]/15'
                                : 'hover:bg-[#1E293B]/10'
                              : 'hover:bg-[#1E293B]/10'
                          }`} 
                          id={`lecture-row-${a.id}`}
                        >
                          {estaEditando ? (
                            /* DESIGN DO EDITOR INTEGRADO DE AULA */
                            <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-4 grid grid-cols-1 md:grid-cols-4 gap-4 animate-scale-up" id="editor-aula-inline">
                              
                              {/* Status e Horas */}
                              <div className="space-y-3 md:col-span-1">
                                <span className="text-[10px] font-mono font-bold uppercase text-[#64748B] tracking-wider block">Aula {a.numero.toString().padStart(2, '0')}</span>
                                <h5 className="text-xs font-bold text-white leading-tight block">{a.titulo}</h5>
                                
                                <div className="space-y-1.5 pt-1.5">
                                  <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase">Status do Estudo</label>
                                  <select
                                    value={editStatus}
                                    onChange={(e: any) => setEditStatus(e.target.value)}
                                    className="w-full bg-[#1E293B] border border-[#2D3748] rounded px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-base sm:text-xs text-[#E2E8F0] outline-none focus:border-[#C5A059] font-sans"
                                  >
                                    <option value={StatusAula.NaoIniciado} className="bg-[#0F172A]">Não Iniciado</option>
                                    <option value={StatusAula.LendoPDF} className="bg-[#0F172A]">Lendo PDF</option>
                                    <option value={StatusAula.AssistindoVideo} className="bg-[#0F172A]">Em Vídeo</option>
                                    <option value={StatusAula.Revisando} className="bg-[#0F172A]">Em Revisão</option>
                                    <option value={StatusAula.Concluido} className="bg-[#0F172A]">Concluído</option>
                                  </select>
                                </div>
                              </div>

                              {/* Horas estudadas e Questões */}
                              <div className="space-y-3 md:col-span-2">
                                <div className="grid grid-cols-2 gap-3">
                                  <div className="space-y-1">
                                    <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase">Tempo (Decimal h)</label>
                                    <input 
                                      type="number" 
                                      step="0.1" 
                                      min="0"
                                      inputMode="decimal"
                                      value={editHoras}
                                      onChange={(e) => setEditHoras(parseFloat(e.target.value) || 0)}
                                      className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 min-h-[42px] sm:min-h-0 text-base sm:text-xs font-bold font-mono text-white focus:border-[#C5A059] outline-none touch-manipulation"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase">Questões Resolvidas</label>
                                    <input 
                                      type="number" 
                                      min="0"
                                      inputMode="numeric"
                                      value={editQuestoes}
                                      onChange={(e) => handleQuestoesChange(parseInt(e.target.value) || 0)}
                                      className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 min-h-[42px] sm:min-h-0 text-base sm:text-xs font-bold font-mono text-white focus:border-[#C5A059] outline-none touch-manipulation"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3" id="edit-questions-sub-row">
                                  <div className="space-y-1">
                                    <label className="text-[9px] font-mono font-bold text-emerald-400 uppercase">Acertos</label>
                                    <input 
                                      type="number" 
                                      min="0"
                                      max={editQuestoes}
                                      inputMode="numeric"
                                      value={editAcertos}
                                      onChange={(e) => handleAcertosChange(parseInt(e.target.value) || 0)}
                                      className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 min-h-[42px] sm:min-h-0 text-base sm:text-xs font-bold font-mono text-emerald-400 focus:border-[#C5A059] outline-none touch-manipulation"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[9px] font-mono font-bold text-rose-400 uppercase">Erros</label>
                                    <input 
                                      type="number" 
                                      min="0"
                                      inputMode="numeric"
                                      value={editErradas}
                                      onChange={(e) => handleErradasChange(parseInt(e.target.value) || 0)}
                                      className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 min-h-[42px] sm:min-h-0 text-base sm:text-xs font-bold font-mono text-rose-400 focus:border-[#C5A059] outline-none touch-manipulation"
                                    />
                                  </div>
                                </div>
                              </div>

                              {/* Ações Guardar / Cancelar */}
                              <div className="flex flex-col sm:flex-row md:flex-col justify-end items-stretch sm:items-center md:items-end gap-2 md:col-span-1 border-t md:border-t-0 border-[#1E293B]/70 pt-3 md:pt-0" id="editor-actions">
                                <button
                                  type="button"
                                  onClick={() => setAulaEmEdicao(null)}
                                  className="w-full md:w-auto px-4 py-2 min-h-[40px] sm:min-h-[34px] bg-[#1E293B] hover:bg-[#1E293B]/80 text-[#94A3B8] hover:text-[#E2E8F0] border border-[#2D3748] rounded text-xs font-semibold transition-all flex items-center justify-center font-sans cursor-pointer touch-manipulation active:scale-98"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => salvarEdicao(m.id, a.id)}
                                  className="w-full md:w-auto px-4 py-2 min-h-[40px] sm:min-h-[34px] bg-[#C5A059] hover:bg-[#C5A059]/90 text-black rounded text-xs font-semibold transition-all flex items-center justify-center gap-1.5 font-sans cursor-pointer touch-manipulation active:scale-98"
                                >
                                  <Save size={13} /> Salvar Aula
                                </button>
                              </div>

                            </div>
                          ) : (
                            /* VISUALIZAÇÃO PADRÃO DE DETALHE DE AULA */
                            <div className="flex flex-col gap-2 text-[#E2E8F0]" id="standard-lecture-view">
                              <div className="flex items-center gap-3">
                                {/* Checkbox se no modo de seleção */}
                                {modoSelecaoMaterias[m.id] && (
                                  <div className="flex items-center pr-1 shrink-0 select-none">
                                    <input
                                      type="checkbox"
                                      checked={aulasSelecionadas.has(a.id)}
                                      onChange={(e) => {
                                        e.stopPropagation();
                                        toggleSelecionarAula(a.id);
                                      }}
                                      className="w-5 h-5 sm:w-4 sm:h-4 rounded bg-[#0C0E12] border-[#2D3748] text-[#C5A059] focus:ring-[#C5A059]/30 focus:ring-offset-[#0C0E12] accent-[#C5A059] cursor-pointer touch-manipulation"
                                    />
                                  </div>
                                )}

                                <div className="flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                  <div 
                                    className="space-y-1.5 cursor-pointer flex-1" 
                                    onClick={() => {
                                      if (modoSelecaoMaterias[m.id]) {
                                        toggleSelecionarAula(a.id);
                                      } else {
                                        iniciarEdicao(m.id, a);
                                      }
                                    }}
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <span className="text-[10px] bg-[#1E293B] font-mono text-[#94A3B8] font-bold px-1.5 py-0.5 rounded border border-[#2D3748]">
                                        Aula {a.numero.toString().padStart(2, '0')}
                                      </span>
                                      {a.professor && (
                                        <span className="text-[10px] bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30 font-semibold px-1.5 py-0.5 rounded shrink-0">
                                          {a.professor}
                                        </span>
                                      )}
                                    <h5 className="font-semibold text-xs sm:text-sm text-white flex-1 hover:text-[#C5A059] transition-colors leading-normal">
                                      {a.titulo}
                                    </h5>
                                    {a.status === StatusAula.Concluido && (
                                      <span className="w-4 h-4 rounded-full bg-[#C5A059] text-black flex items-center justify-center shrink-0">
                                        <Check size={10} strokeWidth={4} />
                                      </span>
                                    )}
                                  </div>
                                  
                                  {/* Estatísticas da Aula (ACH-F6-08 + AUD-06: reconciliadas via SSOT com isolamento TCU Local e casamento canônico) */}
                                  {(() => {
                                    const logsDaMateria = historico.filter(h => isLogTcuLocal(h) && casarMateriaLog(m, h.materiaId));
                                    const recAula = obterMetricasReconciliadasAula(a, logsDaMateria);
                                    const horasAulaExib = recAula.horasEstudadas;
                                    const questoesAulaExib = recAula.questoesResolvidas;
                                    const taxaAulaExib = recAula.taxaAcerto;

                                    return (
                                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B] font-sans" id="lecture-stats-badges">
                                        <span className="flex items-center gap-1">
                                          <Clock size={12} /> <span className="text-[#94A3B8] font-mono font-semibold">{horasAulaExib.toFixed(1)}h</span> estudadas
                                        </span>

                                        <span className="flex items-center gap-1">
                                          <Layers size={12} className="text-[#C5A059]" /> <span className="text-[#94A3B8] font-mono font-semibold">{recAula.sessoesCount}x</span> revisões
                                        </span>
                                        
                                        {questoesAulaExib > 0 ? (
                                          <span className="flex items-center gap-1 font-mono text-[#64748B]">
                                            <HelpCircle size={12} /> <span className="text-[#94A3B8]">{questoesAulaExib} questões</span> (<span className={taxaAulaExib >= 80 ? 'text-[#C5A059] font-bold' : 'text-[#94A3B8]'}>{taxaAulaExib}% acerto</span>)
                                          </span>
                                        ) : (
                                          <span className="text-[10px] text-[#475569]">Nenhuma questão vinculada</span>
                                        )}
                                        
                                        {isAulaConcluidaEfetiva(a) && a.dataConclusao && (
                                          <span className="text-emerald-400 font-semibold font-mono text-[10px]">Concluído {a.dataConclusao}</span>
                                        )}
                                      </div>
                                    );
                                  })()}

                                  {/* Tags Gerais da Aula */}
                                  {a.tags && a.tags.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                      {a.tags.map((tag, tIdx) => (
                                        <span key={tIdx} className="text-[10px] bg-[#1E293B] text-[#94A3B8] px-1.5 py-0.5 rounded border border-[#2D3748]/50">
                                          #{tag}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                   {/* Botão de Tópicos e Micro-conclusão */}
                                  {a.topicos && a.topicos.length > 0 ? (
                                    <div className="pt-1.5 flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleTopicosAula(a.id);
                                        }}
                                        className="min-h-[32px] sm:min-h-0 py-1 px-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#C5A059] hover:text-[#C5A059]/80 transition-colors cursor-pointer touch-manipulation active:scale-95"
                                      >
                                        {topicosAbertos[a.id] ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                        <span>
                                          {a.topicos.length} {a.topicos.length === 1 ? 'tópico indexado' : 'tópicos indexados'}
                                          {' '}({a.topicos.filter(t => t.concluido).length}/{a.topicos.length} concluídos)
                                        </span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setAulaParaEditarTopicos({ materia: m, aula: a });
                                        }}
                                        className="min-h-[32px] sm:min-h-0 inline-flex items-center gap-1 text-xs sm:text-[11px] text-slate-300 sm:text-slate-400 hover:text-[#C5A059] bg-[#1E293B]/80 sm:bg-[#1E293B]/60 hover:bg-[#1E293B] px-2.5 py-1 sm:px-2 sm:py-0.5 rounded border border-[#2D3748] transition-all cursor-pointer font-sans touch-manipulation active:scale-95"
                                        title="Editar títulos, páginas e subtópicos cadastrados"
                                      >
                                        <Edit3 size={11} />
                                        Editar Índices
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="pt-1 flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setMateriaParaIndexar(m);
                                        }}
                                        className="min-h-[32px] sm:min-h-0 px-2.5 py-1 text-xs sm:text-[11px] bg-[#1E293B]/70 hover:bg-[#1E293B] border border-[#2D3748] rounded text-[#C5A059] font-medium transition-all cursor-pointer inline-flex items-center gap-1.5 touch-manipulation active:scale-95"
                                      >
                                        <Sparkles size={11} className="text-[#C5A059]" />
                                        Indexar tópicos
                                      </button>

                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setAulaParaEditarTopicos({ materia: m, aula: a });
                                        }}
                                        className="min-h-[32px] sm:min-h-0 px-2.5 py-1 text-xs sm:text-[11px] bg-[#1E293B]/70 hover:bg-[#1E293B] border border-[#2D3748] rounded text-[#94A3B8] hover:text-white font-medium transition-all cursor-pointer inline-flex items-center gap-1.5 touch-manipulation active:scale-95"
                                        title="Cadastrar tópicos manualmente"
                                      >
                                        <Plus size={11} className="text-[#C5A059]" />
                                        + Cadastrar Tópicos
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 border-[#1E293B]/40 pt-2 sm:pt-0">
                                  {/* Badge de Status real */}
                                  <span className={`text-[9px] font-mono font-bold rounded px-2.5 py-1 tracking-wider uppercase border ${getStatusColor(a.status)}`}>
                                    {a.status}
                                  </span>
                                  
                                  {!modoSelecaoMaterias[m.id] && (
                                    <button
                                      onClick={() => iniciarEdicao(m.id, a)}
                                      className="min-h-[36px] sm:min-h-0 px-3 py-1.5 sm:py-1 bg-[#1E293B] hover:bg-[#1E293B]/80 hover:text-[#C5A059] border border-[#2D3748] rounded text-xs font-semibold text-[#94A3B8] transition-all font-sans cursor-pointer touch-manipulation active:scale-95 inline-flex items-center justify-center"
                                    >
                                      Editar
                                    </button>
                                  )}
                                </div>
                              </div>
                              </div>

                              {/* Acordeão de Subtópicos Expandidos */}
                              {((topicosAbertos[a.id] || (pesquisa.trim().length > 1 && a.topicos?.some(t => t.titulo.toLowerCase().includes(pesquisa.toLowerCase()) || (t.tags && t.tags.some(tag => tag.toLowerCase().includes(pesquisa.toLowerCase())))))) && a.topicos && a.topicos.length > 0) && (
                                <div className="mt-3 p-3.5 rounded-lg bg-[#08090C] border border-[#1E293B] space-y-2.5 animate-fade-in" onClick={e => e.stopPropagation()}>
                                  <div className="flex items-center justify-between border-b border-[#1E293B]/60 pb-1.5 text-[10px] font-mono uppercase text-[#64748B]">
                                    <span className="flex items-center gap-1.5 text-[#C5A059]">
                                      <Sparkles size={11} />
                                      Subtópicos Teóricos & Doutrinários ({a.topicos.length})
                                    </span>
                                    <div className="flex items-center gap-3">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setAulaParaEditarTopicos({ materia: m, aula: a });
                                        }}
                                        className="min-h-[30px] sm:min-h-0 inline-flex items-center gap-1 text-xs sm:text-[10px] text-slate-300 sm:text-slate-400 hover:text-[#C5A059] bg-[#1E293B] px-2 py-1 sm:px-1.5 sm:py-0.5 rounded border border-[#2D3748] cursor-pointer touch-manipulation active:scale-95"
                                      >
                                        <Edit3 size={10} />
                                        Editar
                                      </button>
                                      <span>Micro-conclusão</span>
                                    </div>
                                  </div>
                                  <div className="divide-y divide-[#1E293B]/40">
                                    {a.topicos.map(topico => (
                                      <div key={topico.id} className="py-2 flex items-start justify-between gap-3 text-xs">
                                        <div className="flex items-start gap-2.5 flex-1">
                                          <input
                                            type="checkbox"
                                            checked={!!topico.concluido}
                                            onChange={() => toggleTopicoConcluido(m.id, a, topico.id)}
                                            className="w-5 h-5 sm:w-4 sm:h-4 mt-0.5 rounded bg-[#0C0E12] border-[#2D3748] text-[#C5A059] accent-[#C5A059] cursor-pointer touch-manipulation shrink-0"
                                          />
                                          <div className="flex-1">
                                            <span className={`leading-snug block ${topico.concluido ? 'line-through text-[#64748B]' : 'text-[#E2E8F0]'}`}>
                                              <span className="font-mono text-[#64748B] text-[11px] mr-1.5">{topico.ordem}.</span>
                                              {topico.titulo}
                                            </span>
                                            {topico.tags && topico.tags.length > 0 && (
                                              <div className="flex flex-wrap gap-1 mt-1">
                                                {topico.tags.map((t, idx) => (
                                                  <span key={idx} className="text-[9px] bg-[#1E293B]/70 text-[#C5A059] px-1.5 py-0.2 rounded">
                                                    #{t}
                                                  </span>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        </div>

                                        {(topico.paginaInicio !== undefined || topico.paginaFim !== undefined) && (
                                          <span className="text-[10px] font-mono text-[#94A3B8] bg-[#1E293B] px-1.5 py-0.5 rounded shrink-0">
                                            pág. {topico.paginaInicio ?? '?'}{topico.paginaFim ? `-${topico.paginaFim}` : ''}
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="bg-[#0F172A] border border-[#1E293B] rounded p-8 shadow-sm text-center font-sans space-y-4 text-[#64748B]" id="no-filtered-lessons-box">
            <Search size={32} className="mx-auto text-[#1E293B]" />
            <p className="font-semibold text-white mt-4">Nenhuma aula do Estratégia encontrada.</p>
            <p className="text-xs text-[#94A3B8]">Verifique os filtros de busca ou limpe o termo de busca para visualizar o edital.</p>
          </div>
        )}
      </div>

      {/* Modal de Indexação e Detalhamento de Aulas */}
      {materiaParaIndexar && (
        <ModalIndexacaoAulas
          isOpen={!!materiaParaIndexar}
          onClose={() => {
            setMateriaParaIndexar(null);
            setProfessorInicialIndexacao(undefined);
          }}
          materia={materiaParaIndexar}
          onSalvarAulasIndexadas={handleSalvarAulasIndexadas}
          professorInicial={professorInicialIndexacao}
        />
      )}

      {/* Modal de Edição Manual de Índices e Tópicos */}
      {aulaParaEditarTopicos && (
        <ModalEditarTopicosAula
          aberto={!!aulaParaEditarTopicos}
          materia={aulaParaEditarTopicos.materia}
          aula={aulaParaEditarTopicos.aula}
          onClose={() => setAulaParaEditarTopicos(null)}
          onSalvar={(aulaAtualizada) => {
            onAtualizarAula(aulaParaEditarTopicos.materia.id, aulaAtualizada);
            setAulaParaEditarTopicos(null);
          }}
        />
      )}

      {/* Toast não-bloqueante para redução abaixo do histórico (AUD-08) */}
      {avisoReducaoHistorico && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 max-w-md bg-[#0F172A] border border-amber-500/60 text-amber-200 px-4 py-3 rounded-lg shadow-2xl flex items-start gap-3 animate-scale-up"
        >
          <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-xs leading-relaxed">
            <p className="font-bold text-amber-300 mb-0.5">Aviso de Consolidação</p>
            <p className="text-slate-200">{avisoReducaoHistorico}</p>
          </div>
          <button
            type="button"
            onClick={() => setAvisoReducaoHistorico(null)}
            aria-label="Fechar aviso"
            className="text-slate-400 hover:text-white text-sm font-bold leading-none px-1 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

    </div>
  );
}
