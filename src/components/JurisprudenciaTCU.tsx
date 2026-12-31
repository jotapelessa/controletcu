import React, { useState, useEffect, useMemo } from 'react';
import { 
  Scale, 
  Search, 
  Sparkles, 
  ExternalLink, 
  Copy, 
  Check, 
  Flame, 
  BrainCircuit, 
  Bookmark, 
  BookmarkCheck, 
  Filter, 
  ArrowUpDown,
  Calendar,
  Layers,
  GraduationCap,
  RefreshCw,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  UserCheck,
  Award,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Materia } from '../types';
import { registrarConsumoTokens } from '../utils/geminiTokenTracker';

interface DocumentoTCU {
  key: string;
  numAcordao: string;
  anoAcordao: string;
  colegiado: string;
  area: string;
  tema: string;
  subtema: string;
  enunciado: string;
  enunciadoHtml?: string;
  numSumula?: string;
  dataSessao: string;
  relator: string;
  funcaoRelator: string;
  indexacao?: string;
  paradigmatico?: string;
  urlIntegra: string;
}

interface AnaliseIA {
  teseCentral: string;
  pegadinhaFGV: string;
  casoPratico: string;
  flashcardFrente: string;
  flashcardVerso: string;
}

type TipoOrdenacao = 'data-desc' | 'data-asc' | 'relevancia' | 'acordao-desc' | 'acordao-asc';

const TEMAS_QUENTES_TCU = [
  { label: 'Prescrição (Res. 344/2022)', query: 'prescrição pretensão punitiva ressarcimento' },
  { label: 'Nova Lei Licitações (14.133)', query: 'licitação lei 14.133 pregão eletrônico' },
  { label: 'Desconsideração Personalidade', query: 'desconsideração da personalidade jurídica' },
  { label: 'Sobrepreço e Superfaturamento', query: 'sobrepreço superfaturamento curva ABC' },
  { label: 'Tomada de Contas Especial (TCE)', query: 'tomada de contas especial pressupostos' },
  { label: 'Súmulas do TCU', query: 'súmula tcu' },
  { label: 'Controle Social & Denúncia', query: 'denúncia representação legitimidade' },
  { label: 'Medida Cautelar', query: 'cautelar fumus boni iuris periculum in mora' }
];

interface JurisprudenciaProps {
  materias?: Materia[];
  onAdicionarLog?: (novoLog: any) => void;
}

export default function JurisprudenciaTCU({ materias = [], onAdicionarLog }: JurisprudenciaProps = {}) {
  // Barra de pesquisa inicia COMPLETAMENTE LIMPA
  const [termoBusca, setTermoBusca] = useState('');
  const [termoAtivo, setTermoAtivo] = useState('');
  const [baseSelecionada, setBaseSelecionada] = useState<'jurisprudencia-selecionada' | 'acordao-completo'>('jurisprudencia-selecionada');
  const [quantidadeBusca, setQuantidadeBusca] = useState<number>(20);
  const [inicioOffset, setInicioOffset] = useState<number>(0);
  const [documentos, setDocumentos] = useState<DocumentoTCU[]>([]);
  const [totalEncontrado, setTotalEncontrado] = useState<number>(0);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Estados de Classificação, Ordenação e Filtros
  const [ordenacao, setOrdenacao] = useState<TipoOrdenacao>('data-desc');
  const [filtroAno, setFiltroAno] = useState<string>('todos');
  const [filtroColegiado, setFiltroColegiado] = useState<string>('todos');
  const [filtroArea, setFiltroArea] = useState<string>('todas');
  const [filtroRelator, setFiltroRelator] = useState<string>('todos');
  const [filtroParadigmaApenas, setFiltroParadigmaApenas] = useState<boolean>(false);

  // Caderno de Favoritos local
  const [favoritos, setFavoritos] = useState<Record<string, DocumentoTCU>>(() => {
    try {
      const salvo = localStorage.getItem('superestrategico_jurisprudencia_favoritos');
      return salvo ? JSON.parse(salvo) : {};
    } catch {
      return {};
    }
  });

  // Estado para Análises IA geradas com cache persistente
  const [analisesIA, setAnalisesIA] = useState<Record<string, AnaliseIA>>(() => {
    try {
      const salvo = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_jurisprudencia_analises_cache') : null;
      return salvo ? JSON.parse(salvo) : {};
    } catch {
      return {};
    }
  });
  const [gerandoIA, setGerandoIA] = useState<Record<string, boolean>>({});
  
  // Feedback visual de leitura registrada e cópia
  const [copiadoKey, setCopiadoKey] = useState<string | null>(null);
  const [leituraRegistradaKeys, setLeituraRegistradaKeys] = useState<Record<string, boolean>>({});

  // Modal para alocação flexível de aula/matéria ao registrar leitura
  const [modalAlocacaoDoc, setModalAlocacaoDoc] = useState<DocumentoTCU | null>(null);
  const [materiaAlocadaId, setMateriaAlocadaId] = useState<string>('');
  const [aulaAlocadaId, setAulaAlocadaId] = useState<string>('');
  
  // Filtro de aba interna: "busca" ou "caderno"
  const [subAba, setSubAba] = useState<'busca' | 'caderno'>('busca');

  // Sugestão heurística inteligente de matéria e aula com base em tags, tema e indexação
  const sugerirMateriaEAula = (doc: DocumentoTCU): { materiaId: string; aulaId: string } => {
    const textoDoc = `${doc.tema || ''} ${doc.subtema || ''} ${doc.area || ''} ${doc.indexacao || ''} ${doc.enunciado || ''}`.toLowerCase();
    
    // 1. Licitações e Contratos Administrativos (Direito Administrativo)
    if (textoDoc.includes('licitaç') || textoDoc.includes('14.133') || textoDoc.includes('8.666') || textoDoc.includes('pregão') || textoDoc.includes('contrato administrativo')) {
      const matAdm = materias.find(m => m.sigla === 'ADM' || m.id === 'dir_administrativo' || m.nome.toLowerCase().includes('administrativo'));
      if (matAdm) {
        const aulaLicitacao = matAdm.aulas.find(a => a.titulo.toLowerCase().includes('licitaç') || a.titulo.toLowerCase().includes('14.133') || (a.topicos && a.topicos.some(t => t.titulo.toLowerCase().includes('licitaç'))));
        return {
          materiaId: matAdm.id,
          aulaId: aulaLicitacao ? aulaLicitacao.id : (matAdm.aulas[0]?.id || `${matAdm.sigla}_00`)
        };
      }
    }

    // 2. Orçamento, PPA, LDO, LOA, Responsabilidade Fiscal (AFO)
    if (textoDoc.includes('orçament') || textoDoc.includes('crédito suplementar') || textoDoc.includes('lrf') || textoDoc.includes('responsabilidade fiscal') || textoDoc.includes('precatório')) {
      const matAfo = materias.find(m => m.sigla === 'AFO' || m.id === 'afo' || m.nome.toLowerCase().includes('financeir') || m.nome.toLowerCase().includes('orçament'));
      if (matAfo) {
        let aulaAfo: any;
        if (textoDoc.includes('lrf') || textoDoc.includes('responsabilidade fiscal')) {
          aulaAfo = matAfo.aulas.find(a => a.titulo.toLowerCase().includes('lrf') || a.titulo.toLowerCase().includes('responsabilidade fiscal'));
        }
        if (!aulaAfo) {
          aulaAfo = matAfo.aulas.find(a => a.titulo.toLowerCase().includes('orçament'));
        }
        return {
          materiaId: matAfo.id,
          aulaId: aulaAfo ? aulaAfo.id : (matAfo.aulas[0]?.id || `${matAfo.sigla}_00`)
        };
      }
    }

    // 3. Tomada de Contas Especial, Fiscalização, Sanções do TCU (Controle Externo)
    const matCex = materias.find(m => m.sigla === 'CEX' || m.id === 'controle_externo' || m.nome.toLowerCase().includes('controle')) || materias[0];
    if (matCex) {
      if (textoDoc.includes('tomada de contas especial') || textoDoc.includes('tce')) {
        const aulaTce = matCex.aulas.find(a => a.titulo.toLowerCase().includes('tomada de contas') || a.titulo.toLowerCase().includes('tce'));
        if (aulaTce) return { materiaId: matCex.id, aulaId: aulaTce.id };
      }
      if (textoDoc.includes('processo') || textoDoc.includes('recurso') || textoDoc.includes('rito')) {
        const aulaProc = matCex.aulas.find(a => a.titulo.toLowerCase().includes('processo') || a.titulo.toLowerCase().includes('recurso'));
        if (aulaProc) return { materiaId: matCex.id, aulaId: aulaProc.id };
      }
      return {
        materiaId: matCex.id,
        aulaId: matCex.aulas[0]?.id || `${matCex.sigla}_00`
      };
    }

    return {
      materiaId: materias[0]?.id || 'controle_externo',
      aulaId: materias[0]?.aulas[0]?.id || 'CEX_00'
    };
  };

  // Sincronização reativa de favoritos quando atualizados remotamente ou em outros componentes
  useEffect(() => {
    const handleFavoritosUpdate = () => {
      try {
        const salvo = localStorage.getItem('superestrategico_jurisprudencia_favoritos');
        if (salvo) {
          setFavoritos(JSON.parse(salvo));
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('superestrategico_config_updated', handleFavoritosUpdate);
    window.addEventListener('superestrategico_remote_sync', handleFavoritosUpdate);
    return () => {
      window.removeEventListener('superestrategico_config_updated', handleFavoritosUpdate);
      window.removeEventListener('superestrategico_remote_sync', handleFavoritosUpdate);
    };
  }, []);

  // Buscar ao montar pela primeira vez (termo vazio = busca as jurisprudências mais recentes do TCU)
  useEffect(() => {
    executarBusca('', 0, quantidadeBusca);
  }, []);

  const executarBusca = async (termo: string, offset = 0, qtd = quantidadeBusca) => {
    setCarregando(true);
    setErro(null);
    setInicioOffset(offset);
    setTermoAtivo(termo);

    try {
      const res = await fetch(`/api/jurisprudencia/busca?termo=${encodeURIComponent(termo)}&base=${baseSelecionada}&inicio=${offset}&quantidade=${qtd}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Falha ao buscar jurisprudência no TCU.');
      }

      setDocumentos(data.documentos || []);
      setTotalEncontrado(data.totalEncontrado || (data.documentos ? data.documentos.length : 0));
    } catch (err: any) {
      console.error('Erro na pesquisa do TCU:', err);
      setErro(err.message || 'Erro ao conectar à API do TCU.');
    } finally {
      setCarregando(false);
    }
  };

  // Controles de Paginação (Primeira, Anterior, Próxima, Última)
  const totalPaginas = Math.max(1, Math.ceil(totalEncontrado / quantidadeBusca));
  const paginaAtual = Math.floor(inicioOffset / quantidadeBusca) + 1;

  const irParaPagina = (novaPagina: number) => {
    if (novaPagina < 1 || novaPagina > totalPaginas || carregando) return;
    const novoOffset = (novaPagina - 1) * quantidadeBusca;
    executarBusca(termoAtivo, novoOffset, quantidadeBusca);
  };

  const handleExplicarIA = async (doc: DocumentoTCU) => {
    if (analisesIA[doc.key] || gerandoIA[doc.key]) return;

    setGerandoIA(prev => ({ ...prev, [doc.key]: true }));

    try {
      const userApiKey = typeof window !== 'undefined' ? (localStorage.getItem('superestrategico_user_gemini_api_key') || '') : '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userApiKey) {
        headers['x-gemini-api-key'] = userApiKey;
      }

      const res = await fetch('/api/jurisprudencia/explicar', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          acórdão: doc.numAcordao && doc.anoAcordao ? `${doc.numAcordao}/${doc.anoAcordao}` : '',
          colegiado: doc.colegiado,
          relator: doc.relator,
          area: doc.area,
          tema: doc.tema,
          enunciado: doc.enunciado
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Falha ao gerar didática com IA.');
      }

      setAnalisesIA(prev => {
        const atualizado = { ...prev, [doc.key]: data.analise };
        try {
          localStorage.setItem('superestrategico_jurisprudencia_analises_cache', JSON.stringify(atualizado));
        } catch (e) {
          console.warn('Erro ao salvar cache de jurisprudência:', e);
        }
        return atualizado;
      });

      if (data.usageMetadata) {
        registrarConsumoTokens({
          feature: 'jurisprudencia',
          featureName: `Jurisprudência TCU: Acórdão ${doc.numAcordao || doc.key}`,
          model: data.modeloUtilizado || 'gemini-2.5-flash',
          promptTokens: data.usageMetadata.promptTokenCount || 0,
          candidatesTokens: data.usageMetadata.candidatesTokenCount || 0,
          totalTokens: data.usageMetadata.totalTokenCount || 0
        });
      }
    } catch (err: any) {
      alert(`Erro IA: ${err.message}`);
    } finally {
      setGerandoIA(prev => ({ ...prev, [doc.key]: false }));
    }
  };

  const toggleFavorito = (doc: DocumentoTCU) => {
    setFavoritos(prev => {
      const novo = { ...prev };
      if (novo[doc.key]) {
        delete novo[doc.key];
      } else {
        novo[doc.key] = doc;
      }
      localStorage.setItem('superestrategico_jurisprudencia_favoritos', JSON.stringify(novo));
      window.dispatchEvent(new Event('superestrategico_config_updated'));
      window.dispatchEvent(new CustomEvent('superestrategico_live_push', { detail: { scope: 'full', isExplicitUserAction: true } }));
      return novo;
    });
  };

  // Iniciar registro de leitura do acórdão abrindo modal de alocação com sugestão automática
  const handleAbrirAlocacaoLeitura = (doc: DocumentoTCU) => {
    const sugestao = sugerirMateriaEAula(doc);
    setMateriaAlocadaId(sugestao.materiaId);
    setAulaAlocadaId(sugestao.aulaId);
    setModalAlocacaoDoc(doc);
  };

  // Confirmar registro do LogSessao vinculado à matéria e aula escolhidas
  const handleConfirmarLeituraAcordao = () => {
    if (!modalAlocacaoDoc) return;
    const doc = modalAlocacaoDoc;

    const materiaEscolhida = materias.find(m => m.id === materiaAlocadaId) || materias[0];
    const aulaEscolhida = materiaEscolhida?.aulas.find(a => a.id === aulaAlocadaId) || materiaEscolhida?.aulas[0];

    const identificadorDoc = (doc.numAcordao && doc.anoAcordao)
      ? `Acórdão ${doc.numAcordao}/${doc.anoAcordao}`
      : (doc.numSumula ? `Súmula ${doc.numSumula}` : `Item ${doc.key}`);

    if (onAdicionarLog && materiaEscolhida) {
      onAdicionarLog({
        materiaId: materiaEscolhida.id,
        aulaId: aulaEscolhida ? aulaEscolhida.id : `${materiaEscolhida.sigla || 'CEX'}_00`,
        duracaoMinutos: 15,
        questoesResolvidas: 0,
        questoesAcertadas: 0,
        questoesErradas: 0,
        data: new Date().toISOString(),
        tipo: 'Revisão',
        comentarios: `Leitura de Jurisprudência TCU: ${identificadorDoc} - ${doc.tema || doc.area || 'Controle Externo'}`
      });
      setLeituraRegistradaKeys(prev => ({ ...prev, [doc.key]: true }));
      alert(`✅ Leitura do ${identificadorDoc} registrada com sucesso!\n15 minutos foram adicionados a ${materiaEscolhida.nome}${aulaEscolhida ? ` (Aula ${aulaEscolhida.numero})` : ''}.`);
    } else {
      setLeituraRegistradaKeys(prev => ({ ...prev, [doc.key]: true }));
      alert(`✅ Leitura do ${identificadorDoc} registrada!`);
    }
    setModalAlocacaoDoc(null);
  };

  const copiarTexto = (texto: string, key: string) => {
    navigator.clipboard.writeText(texto);
    setCopiadoKey(key);
    setTimeout(() => setCopiadoKey(null), 2000);
  };

  const salvarComoFlashcard = (doc: DocumentoTCU, analise: AnaliseIA) => {
    try {
      const cardsSalvos = localStorage.getItem('superestrategico_flashcards_custom') || '[]';
      const parsed = JSON.parse(cardsSalvos);
      
      const novoCard = {
        id: `card_${Date.now()}`,
        materia: 'Controle Externo / Jurisprudência TCU',
        frente: analise.flashcardFrente,
        verso: `${analise.flashcardVerso}\n\n[Acórdão ${doc.numAcordao}/${doc.anoAcordao} - ${doc.colegiado}]`,
        dataCriacao: new Date().toISOString()
      };

      parsed.push(novoCard);
      localStorage.setItem('superestrategico_flashcards_custom', JSON.stringify(parsed));
      alert('✅ Flashcard gerado e adicionado com sucesso ao seu acervo de estudos!');
    } catch (err) {
      alert('Erro ao salvar flashcard.');
    }
  };

  // Base bruta de docs (busca ou caderno de favoritos)
  const docsOriginais = subAba === 'caderno' ? Object.values(favoritos) : documentos;

  // Extrair anos, colegiados, áreas e relatores disponíveis
  const { anosDisponiveis, colegiadosDisponiveis, areasDisponiveis, relatoresDisponiveis } = useMemo(() => {
    const anos = new Set<string>();
    const colegiados = new Set<string>();
    const areas = new Set<string>();
    const relatores = new Set<string>();

    docsOriginais.forEach(d => {
      if (d.anoAcordao && d.anoAcordao.length === 4) anos.add(d.anoAcordao);
      if (d.colegiado) colegiados.add(d.colegiado);
      if (d.area) areas.add(d.area);
      if (d.relator && d.relator.trim().length > 2) relatores.add(d.relator.trim());
    });

    return {
      anosDisponiveis: Array.from(anos).sort((a, b) => parseInt(b) - parseInt(a)), // Decrescente
      colegiadosDisponiveis: Array.from(colegiados).sort(),
      areasDisponiveis: Array.from(areas).sort(),
      relatoresDisponiveis: Array.from(relatores).sort()
    };
  }, [docsOriginais]);

  // Função auxiliar de conversão de data 'DD/MM/AAAA' para timestamp
  const parseDataSessao = (dataStr: string, anoFallback: string): number => {
    if (!dataStr) {
      const anoNum = parseInt(anoFallback, 10);
      return !isNaN(anoNum) ? new Date(anoNum, 0, 1).getTime() : 0;
    }
    const partes = dataStr.split('/');
    if (partes.length === 3) {
      const dia = parseInt(partes[0], 10);
      const mes = parseInt(partes[1], 10) - 1;
      const ano = parseInt(partes[2], 10);
      return new Date(ano, mes, dia).getTime();
    }
    return 0;
  };

  // Filtragem e Ordenação
  const docsProcessados = useMemo(() => {
    let filtrados = [...docsOriginais];

    // Filtro por Ano
    if (filtroAno !== 'todos') {
      filtrados = filtrados.filter(d => d.anoAcordao === filtroAno);
    }

    // Filtro por Colegiado
    if (filtroColegiado !== 'todos') {
      filtrados = filtrados.filter(d => d.colegiado === filtroColegiado);
    }

    // Filtro por Área Temática
    if (filtroArea !== 'todas') {
      filtrados = filtrados.filter(d => d.area === filtroArea);
    }

    // Filtro por Relator
    if (filtroRelator !== 'todos') {
      filtrados = filtrados.filter(d => d.relator === filtroRelator);
    }

    // Filtro Paradigmático apenas
    if (filtroParadigmaApenas) {
      filtrados = filtrados.filter(d => !!d.paradigmatico);
    }

    // Ordenação
    filtrados.sort((a, b) => {
      if (ordenacao === 'data-desc') {
        const timeB = parseDataSessao(b.dataSessao, b.anoAcordao);
        const timeA = parseDataSessao(a.dataSessao, a.anoAcordao);
        return timeB - timeA;
      }
      if (ordenacao === 'data-asc') {
        const timeA = parseDataSessao(a.dataSessao, a.anoAcordao);
        const timeB = parseDataSessao(b.dataSessao, b.anoAcordao);
        return timeA - timeB;
      }
      if (ordenacao === 'acordao-desc') {
        const numB = parseInt(b.numAcordao, 10) || 0;
        const numA = parseInt(a.numAcordao, 10) || 0;
        return numB - numA;
      }
      if (ordenacao === 'acordao-asc') {
        const numA = parseInt(a.numAcordao, 10) || 0;
        const numB = parseInt(b.numAcordao, 10) || 0;
        return numA - numB;
      }
      return 0; // 'relevancia' mantém a ordem original da API do TCU
    });

    return filtrados;
  }, [docsOriginais, filtroAno, filtroColegiado, filtroArea, filtroRelator, filtroParadigmaApenas, ordenacao]);

  return (
    <div className="space-y-6 pb-12" id="jurisprudencia-tcu-container">
      
      {/* HEADER DE BOAS-VINDAS E INTELIGÊNCIA */}
      <div className="bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] border border-[#C5A059]/30 rounded-xl p-5 shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 opacity-5 pointer-events-none">
          <Scale size={200} className="text-[#C5A059]" />
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 text-[#C5A059] font-mono text-xs uppercase tracking-widest font-semibold mb-1">
              <Scale size={15} /> Jurisprudência Oficial do TCU & Súmulas Inteligentes
            </div>
            <h2 className="text-2xl font-bold font-display text-white">
              Pesquisa Direta no Tribunal com Mentor IA
            </h2>
            <p className="text-xs text-[#94A3B8] max-w-2xl mt-1">
              Consulte a <strong className="text-slate-200">Jurisprudência Selecionada</strong> do TCU com ordenação cronológica precisa, navegação de páginas (primeira e última), filtros por ministro relator e resumos didáticos gerados pelo <strong className="text-[#C5A059]">Gemini 2.5 Flash</strong>.
            </p>
          </div>

          {/* Alternância de Abas: Busca x Caderno de Favoritos */}
          <div className="flex items-center bg-[#0C0E12] border border-[#2D3748] rounded-lg p-1 shrink-0">
            <button
              onClick={() => setSubAba('busca')}
              className={`px-3 py-1.5 rounded text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                subAba === 'busca'
                  ? 'bg-[#C5A059] text-[#0C0E12] shadow-md'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Search size={13} /> Pesquisa TCU
            </button>
            <button
              onClick={() => setSubAba('caderno')}
              className={`px-3 py-1.5 rounded text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                subAba === 'caderno'
                  ? 'bg-[#C5A059] text-[#0C0E12] shadow-md'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Bookmark size={13} /> Meu Caderno ({Object.keys(favoritos).length})
            </button>
          </div>
        </div>
      </div>

      {subAba === 'busca' && (
        <>
          {/* BARRA DE PESQUISA & ATALHOS QUENTES */}
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl p-4 shadow-md space-y-4">
            <form 
              onSubmit={(e) => {
                e.preventDefault();
                executarBusca(termoBusca, 0, quantidadeBusca);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={termoBusca}
                  onChange={(e) => setTermoBusca(e.target.value)}
                  placeholder="Pesquisar por assunto, número do acórdão, relator ou termo jurídico (deixe em branco para ver os mais recentes)..."
                  className="w-full bg-[#0C0E12] border border-[#2D3748] focus:border-[#C5A059] rounded-lg pl-10 pr-9 py-2.5 text-base sm:text-sm text-white placeholder-[#64748B] focus:outline-none transition-all"
                />
                {termoBusca && (
                  <button
                    type="button"
                    onClick={() => {
                      setTermoBusca('');
                      executarBusca('', 0, quantidadeBusca);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-white cursor-pointer"
                    title="Limpar pesquisa"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              {/* Seletor de Quantidade de Resultados */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={quantidadeBusca}
                  onChange={(e) => {
                    const novaQtd = parseInt(e.target.value, 10);
                    setQuantidadeBusca(novaQtd);
                    executarBusca(termoBusca, 0, novaQtd);
                  }}
                  className="flex-1 sm:flex-none bg-[#0C0E12] border border-[#2D3748] rounded-lg px-2.5 py-2.5 text-base sm:text-xs text-[#94A3B8] focus:border-[#C5A059] focus:outline-none font-mono"
                  title="Quantidade de registros por página"
                >
                  <option value={15}>15 por pág</option>
                  <option value={20}>20 por pág</option>
                  <option value={30}>30 por pág</option>
                  <option value={50}>50 por pág</option>
                </select>

                <button
                  type="submit"
                  disabled={carregando}
                  className="flex-1 sm:flex-none px-5 py-2.5 bg-[#C5A059] hover:bg-[#C5A059]/90 disabled:opacity-50 text-[#0C0E12] font-bold text-xs uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer shadow whitespace-nowrap min-h-[42px]"
                >
                  {carregando ? <RefreshCw size={15} className="animate-spin" /> : <Search size={15} />}
                  <span>Buscar</span>
                </button>
              </div>
            </form>

            {/* Temas Quentes em Destaque */}
            <div>
              <div className="flex items-center gap-1.5 text-[10px] text-[#64748B] uppercase tracking-wider font-mono font-semibold mb-2">
                <Flame size={12} className="text-amber-500" /> Temas Quentes do TCU (Clique Rápido):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TEMAS_QUENTES_TCU.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setTermoBusca(item.query);
                      executarBusca(item.query, 0, quantidadeBusca);
                    }}
                    className="text-xs px-3 py-1.5 min-h-[34px] flex items-center rounded-lg bg-[#1E293B]/70 hover:bg-[#C5A059]/20 hover:text-[#C5A059] text-[#94A3B8] border border-[#2D3748] transition-all cursor-pointer touch-manipulation active:scale-95"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* BARRA AVANÇADA DE CLASSIFICAÇÃO, ORDENAÇÃO E FILTROS */}
      <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl p-3.5 shadow-md flex flex-wrap items-center justify-between gap-3 text-xs">
        
        {/* Esquerda: Ordenação por Data / Relevância */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-[#C5A059] font-mono font-bold uppercase text-[11px] mr-1">
            <ArrowUpDown size={14} /> Ordenar:
          </span>

          <button
            onClick={() => setOrdenacao('data-desc')}
            className={`px-3 py-1.5 min-h-[36px] flex items-center rounded-lg text-xs font-mono transition-all cursor-pointer touch-manipulation active:scale-95 ${
              ordenacao === 'data-desc'
                ? 'bg-[#C5A059] text-[#0C0E12] font-bold shadow'
                : 'bg-[#1E293B] text-[#94A3B8] hover:text-white border border-[#2D3748]'
            }`}
            title="Mais recentes primeiro (ano e data da sessão)"
          >
            ⚡ Mais Recentes<span className="hidden sm:inline"> (Nova ➔ Antiga)</span>
          </button>

          <button
            onClick={() => setOrdenacao('data-asc')}
            className={`px-3 py-1.5 min-h-[36px] flex items-center rounded-lg text-xs font-mono transition-all cursor-pointer touch-manipulation active:scale-95 ${
              ordenacao === 'data-asc'
                ? 'bg-[#C5A059] text-[#0C0E12] font-bold shadow'
                : 'bg-[#1E293B] text-[#94A3B8] hover:text-white border border-[#2D3748]'
            }`}
            title="Mais antigas primeiro (ano e data da sessão)"
          >
            ⏳ Mais Antigas<span className="hidden sm:inline"> (Antiga ➔ Nova)</span>
          </button>

          <button
            onClick={() => setOrdenacao('relevancia')}
            className={`px-3 py-1.5 min-h-[36px] flex items-center rounded-lg text-xs font-mono transition-all cursor-pointer touch-manipulation active:scale-95 ${
              ordenacao === 'relevancia'
                ? 'bg-[#C5A059] text-[#0C0E12] font-bold shadow'
                : 'bg-[#1E293B] text-[#94A3B8] hover:text-white border border-[#2D3748]'
            }`}
            title="Ordem oficial de relevância temática do TCU"
          >
            🎯 Relevância TCU
          </button>
        </div>

        {/* Direita: Filtros por Ano, Colegiado, Área e Relator */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-[#64748B] font-mono uppercase text-[11px]">
            <Filter size={13} /> Filtros:
          </span>

          {/* Filtro por Ano */}
          <select
            value={filtroAno}
            onChange={(e) => setFiltroAno(e.target.value)}
            className="bg-[#1E293B] border border-[#2D3748] rounded px-2.5 py-1.5 sm:py-1 min-h-[38px] text-base sm:text-xs text-[#E2E8F0] focus:border-[#C5A059] focus:outline-none font-mono cursor-pointer"
          >
            <option value="todos">Todos os Anos</option>
            {anosDisponiveis.map(ano => (
              <option key={ano} value={ano}>Ano {ano}</option>
            ))}
          </select>

          {/* Filtro por Colegiado */}
          <select
            value={filtroColegiado}
            onChange={(e) => setFiltroColegiado(e.target.value)}
            className="bg-[#1E293B] border border-[#2D3748] rounded px-2.5 py-1.5 sm:py-1 min-h-[38px] text-base sm:text-xs text-[#E2E8F0] focus:border-[#C5A059] focus:outline-none font-mono cursor-pointer"
          >
            <option value="todos">Todos Colegiados</option>
            {colegiadosDisponiveis.map(col => (
              <option key={col} value={col}>{col}</option>
            ))}
          </select>

          {/* Filtro por Relator */}
          {relatoresDisponiveis.length > 0 && (
            <select
              value={filtroRelator}
              onChange={(e) => setFiltroRelator(e.target.value)}
              className="bg-[#1E293B] border border-[#2D3748] rounded px-2.5 py-1.5 sm:py-1 min-h-[38px] text-base sm:text-xs text-[#E2E8F0] focus:border-[#C5A059] focus:outline-none font-mono cursor-pointer max-w-[150px] truncate"
              title="Filtrar por Ministro Relator"
            >
              <option value="todos">Todos Relatores</option>
              {relatoresDisponiveis.map(rel => (
                <option key={rel} value={rel}>{rel}</option>
              ))}
            </select>
          )}

          {/* Botão de Limpar Filtros */}
          {(filtroAno !== 'todos' || filtroColegiado !== 'todos' || filtroArea !== 'todas' || filtroRelator !== 'todos' || filtroParadigmaApenas) && (
            <button
              onClick={() => {
                setFiltroAno('todos');
                setFiltroColegiado('todos');
                setFiltroArea('todas');
                setFiltroRelator('todos');
                setFiltroParadigmaApenas(false);
              }}
              className="text-[10px] text-rose-400 hover:text-rose-300 font-mono underline cursor-pointer ml-1"
            >
              Limpar Filtros
            </button>
          )}
        </div>

      </div>

      {/* BARRA DE CONTROLE DE PÁGINAS (PRIMEIRA, ANTERIOR, PRÓXIMA, ÚLTIMA) */}
      {subAba === 'busca' && totalEncontrado > 0 && (
        <div className="bg-[#0C0E12] border border-[#1E293B] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="text-[#94A3B8]">
            Página <strong className="text-white">{paginaAtual}</strong> de <strong className="text-white">{totalPaginas}</strong> 
            <span className="text-[#64748B] ml-2">({totalEncontrado} deliberações oficiais encontradas)</span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-1">
            <button
              onClick={() => irParaPagina(1)}
              disabled={paginaAtual === 1 || carregando}
              className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded bg-[#1E293B] hover:bg-[#2D3748] disabled:opacity-40 disabled:hover:bg-[#1E293B] text-[#E2E8F0] flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 touch-manipulation"
              title="Ir para a Primeira Página"
            >
              <ChevronsLeft size={15} /><span className="hidden sm:inline"> Primeira</span>
            </button>

            <button
              onClick={() => irParaPagina(paginaAtual - 1)}
              disabled={paginaAtual === 1 || carregando}
              className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded bg-[#1E293B] hover:bg-[#2D3748] disabled:opacity-40 disabled:hover:bg-[#1E293B] text-[#E2E8F0] flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 touch-manipulation"
              title="Página Anterior"
            >
              <ChevronLeft size={15} /><span className="hidden sm:inline"> Anterior</span>
            </button>

            <span className="min-h-[38px] min-w-[38px] px-2.5 py-1 bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] font-bold rounded text-xs flex items-center justify-center">
              {paginaAtual}
            </span>

            <button
              onClick={() => irParaPagina(paginaAtual + 1)}
              disabled={paginaAtual === totalPaginas || carregando}
              className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded bg-[#1E293B] hover:bg-[#2D3748] disabled:opacity-40 disabled:hover:bg-[#1E293B] text-[#E2E8F0] flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 touch-manipulation"
              title="Próxima Página"
            >
              <span className="hidden sm:inline">Próxima </span><ChevronRight size={15} />
            </button>

            <button
              onClick={() => irParaPagina(totalPaginas)}
              disabled={paginaAtual === totalPaginas || carregando}
              className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded bg-[#1E293B] hover:bg-[#2D3748] disabled:opacity-40 disabled:hover:bg-[#1E293B] text-[#E2E8F0] flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 touch-manipulation"
              title="Ir para a Última Página"
            >
              <span className="hidden sm:inline">Última </span><ChevronsRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* FEEDBACK DE ERRO */}
      {erro && (
        <div className="p-4 bg-rose-950/40 border border-rose-500/50 rounded-xl text-rose-300 text-xs flex items-center gap-2.5">
          <Scale size={18} className="text-rose-400 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {/* LISTAGEM DE CARDS DE JURISPRUDÊNCIA */}
      <div className="space-y-4">
        {docsProcessados.length === 0 && !carregando && (
          <div className="p-12 text-center bg-[#0F172A]/50 border border-dashed border-[#1E293B] rounded-xl">
            <Scale size={42} className="mx-auto text-[#64748B] mb-3 opacity-40" />
            <h3 className="text-sm font-bold text-white mb-1">
              {subAba === 'busca' ? 'Nenhuma deliberação encontrada com os filtros atuais' : 'Nenhum acórdão filtrado no caderno'}
            </h3>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              Tente redefinir os filtros de Ano, Colegiado ou buscar por termos como licitação, prescrição ou TCE.
            </p>
          </div>
        )}

        {docsProcessados.map((doc) => {
          const isFav = !!favoritos[doc.key];
          const analise = analisesIA[doc.key];
          const isProcessandoIA = !!gerandoIA[doc.key];

          return (
            <div
              key={doc.key}
              className={`bg-[#0F172A] border ${isFav ? 'border-[#C5A059]/60 shadow-lg shadow-[#C5A059]/5' : 'border-[#1E293B]'} rounded-xl p-3.5 sm:p-5 transition-all hover:border-[#2D3748] space-y-4 relative`}
            >
              {/* Topo do Card: Identificação, Colegiado, Data e Ações */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30">
                    Acórdão {doc.numAcordao}/{doc.anoAcordao} - {doc.colegiado}
                  </span>

                  {doc.paradigmatico && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1" title={doc.paradigmatico}>
                      <Award size={11} /> Tese Paradigmática
                    </span>
                  )}

                  {doc.area && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#1E293B] text-[#94A3B8] border border-[#2D3748]">
                      Área: {doc.area}
                    </span>
                  )}

                  {doc.tema && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#1E293B] text-emerald-400/90 border border-emerald-500/20">
                      Tema: {doc.tema}
                    </span>
                  )}

                  {doc.dataSessao && (
                    <span className="text-[10px] text-amber-400/90 font-mono font-semibold flex items-center gap-1">
                      <Calendar size={11} /> Sessão: {doc.dataSessao}
                    </span>
                  )}
                </div>

                {/* Ações Rápidas */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => toggleFavorito(doc)}
                    className={`p-1.5 rounded transition-colors cursor-pointer ${
                      isFav 
                        ? 'text-[#C5A059] bg-[#C5A059]/10' 
                        : 'text-[#64748B] hover:text-white hover:bg-[#1E293B]'
                    }`}
                    title={isFav ? 'Remover dos Favoritos' : 'Salvar no Meu Caderno'}
                  >
                    {isFav ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                  </button>

                  <button
                    onClick={() => copiarTexto(`TCU, Acórdão ${doc.numAcordao}/${doc.anoAcordao} - ${doc.colegiado}. Enunciado: "${doc.enunciado}"`, doc.key)}
                    className="p-1.5 text-[#64748B] hover:text-white hover:bg-[#1E293B] rounded transition-colors cursor-pointer"
                    title="Copiar citação para redação/revisão"
                  >
                    {copiadoKey === doc.key ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
                  </button>

                  <a
                    href={doc.urlIntegra}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 text-[#64748B] hover:text-[#C5A059] hover:bg-[#1E293B] rounded transition-colors flex items-center gap-1 text-[11px] font-mono"
                    title="Ver no portal do TCU"
                  >
                    <ExternalLink size={14} /> Íntegra
                  </a>
                </div>
              </div>

              {/* Enunciado Oficial da Jurisprudência */}
              <div className="text-sm text-[#E2E8F0] leading-relaxed font-sans bg-[#0C0E12]/60 p-3.5 rounded-lg border border-[#1E293B]">
                <p className="font-serif italic text-[13.5px] text-slate-200">
                  "{doc.enunciado}"
                </p>
              </div>

              {/* Informações de Relatoria e Subtema */}
              <div className="flex flex-wrap items-center justify-between text-[11px] text-[#64748B] font-mono gap-2">
                <div className="flex items-center gap-2">
                  {doc.relator && (
                    <span className="flex items-center gap-1">
                      <UserCheck size={12} className="text-[#C5A059]" /> Relator(a): <strong className="text-[#94A3B8]">{doc.relator}</strong> ({doc.funcaoRelator || 'Ministro'})
                    </span>
                  )}
                  {doc.subtema && (
                    <span className="ml-2">Subtema: <strong className="text-[#94A3B8]">{doc.subtema}</strong></span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleAbrirAlocacaoLeitura(doc)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      leituraRegistradaKeys[doc.key]
                        ? 'bg-sky-950/40 text-sky-400 border border-sky-500/30'
                        : 'bg-[#1E293B] hover:bg-[#2D3748] text-sky-400 hover:text-sky-300 border border-sky-500/30'
                    }`}
                    title="Registrar 15 minutos de leitura vinculando à aula e matéria mais adequadas"
                  >
                    <GraduationCap size={13} />
                    <span>{leituraRegistradaKeys[doc.key] ? '✓ Leitura Registrada' : '📖 Registrar Leitura (15m)'}</span>
                  </button>

                  {/* Botão para Acionar o Gemini 2.5 Flash */}
                  <button
                    onClick={() => handleExplicarIA(doc)}
                    disabled={isProcessandoIA}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold font-mono tracking-wide flex items-center gap-1.5 transition-all cursor-pointer ${
                      analise 
                        ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/30'
                        : 'bg-gradient-to-r from-amber-500/20 to-[#C5A059]/20 hover:from-amber-500/30 hover:to-[#C5A059]/30 text-[#C5A059] border border-[#C5A059]/40'
                    }`}
                  >
                    <BrainCircuit size={14} className={isProcessandoIA ? 'animate-spin' : ''} />
                    <span>{isProcessandoIA ? 'Analisando com IA...' : analise ? 'Didática IA Ativa' : '🧠 Explicar com IA (FGV)'}</span>
                  </button>
                </div>
              </div>

              {/* SEÇÃO DA ANÁLISE DIDÁTICA DO GEMINI */}
              <AnimatePresence>
                {analise && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="pt-2 border-t border-[#1E293B] space-y-3"
                  >
                    <div className="bg-gradient-to-br from-[#1E293B]/90 via-[#0F172A] to-[#1E293B]/70 border border-[#C5A059]/30 rounded-lg p-4 space-y-3">
                      
                      {/* Tese Central */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#C5A059] uppercase tracking-wider font-mono">
                          <Sparkles size={13} /> Tese Central em 1 Frase:
                        </div>
                        <p className="text-xs text-white leading-relaxed font-sans font-medium">
                          {analise.teseCentral}
                        </p>
                      </div>

                      {/* Pegadinha de Prova FGV / Cebraspe */}
                      <div className="space-y-1 bg-amber-950/20 border border-amber-500/30 p-2.5 rounded">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-400 uppercase tracking-wider font-mono">
                          <Scale size={13} /> Atenção com Pegadinhas de Prova:
                        </div>
                        <p className="text-xs text-amber-200/90 leading-relaxed font-sans">
                          {analise.pegadinhaFGV}
                        </p>
                      </div>

                      {/* Caso Prático */}
                      {analise.casoPratico && (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-400 uppercase tracking-wider font-mono">
                            <Layers size={13} /> Caso Prático de Fiscalização:
                          </div>
                          <p className="text-xs text-[#94A3B8] leading-relaxed font-sans">
                            {analise.casoPratico}
                          </p>
                        </div>
                      )}

                      {/* Flashcard Gerado e Botão de Salvar */}
                      <div className="pt-2 border-t border-[#2D3748] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs">
                          <span className="text-[10px] text-emerald-400 font-mono font-bold block uppercase">Sugestão de Flashcard:</span>
                          <span className="text-[#E2E8F0] font-sans italic text-[11px]">"{analise.flashcardFrente}"</span>
                        </div>
                        <button
                          onClick={() => salvarComoFlashcard(doc, analise)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[11px] font-bold font-mono tracking-wide flex items-center justify-center gap-1.5 transition-all shrink-0 cursor-pointer shadow"
                        >
                          <GraduationCap size={13} /> Salvar no Meu Flashcard
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

            </div>
          );
        })}
      </div>

      {/* Modal de Alocação Flexível de Matéria e Aula para Leitura de Jurisprudência */}
      <AnimatePresence>
        {modalAlocacaoDoc && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#0F172A] border border-[#1E293B] rounded-lg shadow-2xl max-w-md w-full overflow-hidden"
            >
              <div className="p-4 border-b border-[#1E293B] flex items-center justify-between bg-[#0C0E12]">
                <div className="flex items-center gap-2">
                  <GraduationCap className="text-[#C5A059]" size={18} />
                  <h3 className="text-sm font-bold text-white font-mono">
                    Registrar Estudo de Jurisprudência
                  </h3>
                </div>
                <button
                  onClick={() => setModalAlocacaoDoc(null)}
                  className="text-gray-400 hover:text-white p-1 rounded hover:bg-[#1E293B] transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-4 space-y-4">
                <div className="bg-[#1E293B]/40 p-3 rounded border border-white/5 text-xs text-slate-300">
                  <span className="font-bold text-[#C5A059] block mb-1">
                    {modalAlocacaoDoc.numAcordao ? `Acórdão ${modalAlocacaoDoc.numAcordao}/${modalAlocacaoDoc.anoAcordao}` : (modalAlocacaoDoc.numSumula ? `Súmula ${modalAlocacaoDoc.numSumula}` : 'Decisão TCU')}
                  </span>
                  <p className="line-clamp-2 text-slate-400 text-[11px]">
                    {modalAlocacaoDoc.enunciado}
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-[#94A3B8] block mb-1">
                      1. Disciplina Destino:
                    </label>
                    <select
                      value={materiaAlocadaId}
                      onChange={(e) => {
                        const novaMatId = e.target.value;
                        setMateriaAlocadaId(novaMatId);
                        const mat = materias.find(m => m.id === novaMatId);
                        setAulaAlocadaId(mat?.aulas[0]?.id || '');
                      }}
                      className="w-full bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-2 text-xs text-white focus:border-[#C5A059] outline-none"
                    >
                      {materias.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.sigla} - {m.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-[#94A3B8] block mb-1">
                      2. Aula Destino:
                    </label>
                    <select
                      value={aulaAlocadaId}
                      onChange={(e) => setAulaAlocadaId(e.target.value)}
                      className="w-full bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-2 text-xs text-white focus:border-[#C5A059] outline-none"
                    >
                      {materias.find(m => m.id === materiaAlocadaId)?.aulas.map(a => (
                        <option key={a.id} value={a.id}>
                          Aula {a.numero.toString().padStart(2, '0')} - {a.titulo}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="text-[11px] text-slate-400 bg-sky-950/20 border border-sky-500/20 p-2.5 rounded">
                  ⏱ <strong>Tempo a computar:</strong> 15 minutos em modo <em>Revisão</em> integrando o progresso da matéria selecionada.
                </div>
              </div>

              <div className="p-3 border-t border-[#1E293B] bg-[#0C0E12] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalAlocacaoDoc(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-white rounded hover:bg-[#1E293B] transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarLeituraAcordao}
                  className="px-4 py-1.5 text-xs font-bold text-black bg-[#C5A059] hover:bg-[#C5A059]/90 rounded transition-colors shadow-md"
                >
                  Confirmar e Registrar (15m)
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
