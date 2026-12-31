import React, { useState, useEffect } from 'react';
import { Materia, Aula, TopicoAula } from '../types';
import { 
  X, 
  Plus, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  Check, 
  FileText, 
  ListFilter, 
  Sparkles, 
  BookOpen, 
  Tag as TagIcon,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { parseNotebookLMSumario, formatarTopicosParaMarkdown } from '../utils/sumarioParser';

interface ModalEditarTopicosAulaProps {
  aberto: boolean;
  materia: Materia;
  aula: Aula;
  onClose: () => void;
  onSalvar: (aulaAtualizada: Aula) => void;
}

export default function ModalEditarTopicosAula({
  aberto,
  materia,
  aula,
  onClose,
  onSalvar
}: ModalEditarTopicosAulaProps) {
  const [modoAba, setModoAba] = useState<'estruturado' | 'markdown'>('estruturado');
  const [tituloAula, setTituloAula] = useState(aula.titulo || '');
  const [tagsAula, setTagsAula] = useState<string[]>(aula.tags || []);
  const [novaTagAulaInput, setNovaTagAulaInput] = useState('');
  
  // Tópicos em edição
  const [topicos, setTopicos] = useState<TopicoAula[]>(() => {
    return (aula.topicos || []).map((t, idx) => ({
      ...t,
      ordem: t.ordem || idx + 1,
      tags: [...(t.tags || [])]
    }));
  });

  // Modo Markdown raw
  const [markdownText, setMarkdownText] = useState('');
  const [tagInputsTopico, setTagInputsTopico] = useState<{ [topicoId: string]: string }>({});
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);
  const [mensagemErro, setMensagemErro] = useState<string | null>(null);

  // Inicializar dados ao abrir modal ou trocar aula
  useEffect(() => {
    if (aberto) {
      setTituloAula(aula.titulo || '');
      setTagsAula(aula.tags || []);
      const tops = (aula.topicos || []).map((t, idx) => ({
        ...t,
        ordem: t.ordem || idx + 1,
        tags: [...(t.tags || [])]
      }));
      setTopicos(tops);
      setMarkdownText(formatarTopicosParaMarkdown({
        numero: aula.numero,
        titulo: aula.titulo,
        tags: aula.tags,
        topicos: tops
      }));
      setModoAba('estruturado');
      setMensagemSucesso(null);
      setMensagemErro(null);
    }
  }, [aberto, aula]);

  if (!aberto) return null;

  // --- Funções para Tags da Aula ---
  const handleAdicionarTagAula = () => {
    const limpa = novaTagAulaInput.trim().replace(/^#/, '');
    if (!limpa) return;
    if (!tagsAula.includes(limpa)) {
      setTagsAula(prev => [...prev, limpa]);
    }
    setNovaTagAulaInput('');
  };

  const handleRemoverTagAula = (tagRemover: string) => {
    setTagsAula(prev => prev.filter(t => t !== tagRemover));
  };

  // --- Funções para Tópicos Estruturados ---
  const handleAdicionarTopico = () => {
    const novaOrdem = topicos.length + 1;
    const novoTopico: TopicoAula = {
      id: `topico_${aula.numero}_${novaOrdem}_${Math.random().toString(36).substring(2, 7)}`,
      ordem: novaOrdem,
      titulo: `Novo Tópico ${novaOrdem}`,
      tags: [],
      concluido: false
    };
    setTopicos(prev => [...prev, novoTopico]);
  };

  const handleAtualizarTopico = (topicoId: string, campo: Partial<TopicoAula>) => {
    setTopicos(prev => prev.map(t => t.id === topicoId ? { ...t, ...campo } : t));
  };

  const handleRemoverTopico = (topicoId: string) => {
    setTopicos(prev => {
      const filtrados = prev.filter(t => t.id !== topicoId);
      return filtrados.map((t, idx) => ({ ...t, ordem: idx + 1 }));
    });
  };

  const handleMoverTopico = (index: number, direcao: 'cima' | 'baixo') => {
    if (direcao === 'cima' && index === 0) return;
    if (direcao === 'baixo' && index === topicos.length - 1) return;

    const novos = [...topicos];
    const targetIdx = direcao === 'cima' ? index - 1 : index + 1;
    const temp = novos[index];
    novos[index] = novos[targetIdx];
    novos[targetIdx] = temp;

    // Atualizar ordem numérica sequencial
    const reordenados = novos.map((t, idx) => ({ ...t, ordem: idx + 1 }));
    setTopicos(reordenados);
  };

  // Tags dentro de tópicos
  const handleAdicionarTagTopico = (topicoId: string) => {
    const raw = tagInputsTopico[topicoId] || '';
    const limpa = raw.trim().replace(/^#/, '');
    if (!limpa) return;

    setTopicos(prev => prev.map(t => {
      if (t.id !== topicoId) return t;
      const tagsExistentes = t.tags || [];
      if (tagsExistentes.includes(limpa)) return t;
      return { ...t, tags: [...tagsExistentes, limpa] };
    }));

    setTagInputsTopico(prev => ({ ...prev, [topicoId]: '' }));
  };

  const handleRemoverTagTopico = (topicoId: string, tagRemover: string) => {
    setTopicos(prev => prev.map(t => {
      if (t.id !== topicoId) return t;
      return { ...t, tags: (t.tags || []).filter(tag => tag !== tagRemover) };
    }));
  };

  // --- Sincronização com Modo Markdown ---
  const handleSincronizarMarkdownParaEstruturado = (mostrarMensagem = true): boolean => {
    try {
      setMensagemErro(null);
      const parsed = parseNotebookLMSumario(markdownText, aula.numero);
      if (parsed.length === 0) {
        setMensagemErro('Não foi possível extrair tópicos do texto. Verifique a formatação com traços/bullets (ex: "- [Páginas 1-10] Título #tag").');
        return false;
      }
      
      const aulaParsed = parsed[0];
      if (aulaParsed.titulo) {
        setTituloAula(aulaParsed.titulo);
      }
      if (aulaParsed.tags && aulaParsed.tags.length > 0) {
        setTagsAula(Array.from(new Set([...tagsAula, ...aulaParsed.tags])));
      }

      // Preservar estado concluído e IDs existentes quando houver correspondência de títulos
      const mapaExistentes = new Map<string, TopicoAula>(topicos.map(t => [t.titulo.trim().toLowerCase(), t]));

      const novosTopicos: TopicoAula[] = aulaParsed.topicos.map((t, idx) => {
        const existente = mapaExistentes.get(t.titulo.trim().toLowerCase());
        return {
          id: existente?.id || t.id || `topico_${aula.numero}_${idx + 1}_${Math.random().toString(36).substring(2, 7)}`,
          ordem: idx + 1,
          titulo: t.titulo,
          paginaInicio: t.paginaInicio,
          paginaFim: t.paginaFim,
          tags: t.tags || [],
          concluido: t.concluido !== undefined ? t.concluido : (existente ? !!existente.concluido : false)
        };
      });

      setTopicos(novosTopicos);
      setModoAba('estruturado');
      if (mostrarMensagem) {
        setMensagemSucesso(`Sumário processado! ${novosTopicos.length} tópicos importados com sucesso.`);
        setTimeout(() => setMensagemSucesso(null), 3000);
      }
      return true;
    } catch (err: any) {
      setMensagemErro(`Erro ao processar markdown: ${err.message}`);
      return false;
    }
  };

  const handleAlternarParaMarkdown = () => {
    const md = formatarTopicosParaMarkdown({
      numero: aula.numero,
      titulo: tituloAula,
      tags: tagsAula,
      topicos
    });
    setMarkdownText(md);
    setModoAba('markdown');
  };

  const handleAlternarParaEstruturado = () => {
    if (modoAba === 'markdown') {
      handleSincronizarMarkdownParaEstruturado(false);
    } else {
      setModoAba('estruturado');
    }
  };

  // --- Salvar Final ---
  const handleSalvarFinal = () => {
    let topicosFinais = topicos;
    let tituloFinal = tituloAula;
    let tagsFinais = tagsAula;

    // Se estiver na aba Markdown, sincroniza e valida antes de salvar para não perder as alterações de texto
    if (modoAba === 'markdown') {
      try {
        setMensagemErro(null);
        const parsed = parseNotebookLMSumario(markdownText, aula.numero);
        if (parsed.length === 0) {
          setMensagemErro('Não foi possível extrair tópicos do markdown. Verifique o formato com bullets (ex: "- [Páginas 1-10] Título #tag") antes de salvar.');
          return;
        }

        const aulaParsed = parsed[0];
        if (aulaParsed.titulo) tituloFinal = aulaParsed.titulo;
        if (aulaParsed.tags && aulaParsed.tags.length > 0) {
          tagsFinais = Array.from(new Set([...tagsAula, ...aulaParsed.tags]));
        }

        const mapaExistentes = new Map<string, TopicoAula>(topicos.map(t => [t.titulo.trim().toLowerCase(), t]));
        topicosFinais = aulaParsed.topicos.map((t, idx) => {
          const existente = mapaExistentes.get(t.titulo.trim().toLowerCase());
          return {
            id: existente?.id || t.id || `topico_${aula.numero}_${idx + 1}_${Math.random().toString(36).substring(2, 7)}`,
            ordem: idx + 1,
            titulo: t.titulo,
            paginaInicio: t.paginaInicio,
            paginaFim: t.paginaFim,
            tags: t.tags || [],
            concluido: t.concluido !== undefined ? t.concluido : (existente ? !!existente.concluido : false)
          };
        });
      } catch (err: any) {
        setMensagemErro(`Erro ao processar markdown: ${err.message}`);
        return;
      }
    }

    const aulaAtualizada: Aula = {
      ...aula,
      titulo: tituloFinal.trim() || aula.titulo,
      tags: tagsFinais,
      topicos: topicosFinais.map((t, idx) => ({
        ...t,
        ordem: idx + 1,
        titulo: t.titulo.trim()
      })),
      sumarioRaw: markdownText || undefined
    };

    onSalvar(aulaAtualizada);
    onClose();
  };

  return (
    <div 
      className="fixed inset-0 bg-[#0C0E12]/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-6 z-[70] animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="bg-[#0F172A] border border-[#1E293B] rounded-xl w-[96vw] sm:w-full max-w-4xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden font-sans"
        onClick={e => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="p-3.5 sm:p-4 md:p-5 border-b border-[#1E293B] flex items-start sm:items-center justify-between gap-3 bg-[#0C0E12]/60">
          <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <span 
              className="text-xs font-mono font-bold px-2 py-1 rounded text-white shadow-sm shrink-0 mt-0.5 sm:mt-0"
              style={{ backgroundColor: materia.cor || '#3b82f6' }}
            >
              {materia.sigla}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm md:text-base font-bold text-white flex items-center gap-2 truncate">
                  <BookOpen size={17} className="text-[#C5A059] shrink-0" />
                  <span>Editar Índices · Aula {aula.numero.toString().padStart(2, '0')}</span>
                </h3>
              </div>
              <p className="text-[11px] sm:text-xs text-[#94A3B8] line-clamp-1 sm:line-clamp-none">
                {materia.nome} · Personalize tópicos, páginas e tags
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 text-slate-400 hover:text-white hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer shrink-0 touch-manipulation active:scale-95"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Notificações / Feedbacks */}
        {mensagemSucesso && (
          <div className="bg-emerald-950/80 border-b border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-400 flex items-center gap-2">
            <CheckCircle2 size={15} />
            {mensagemSucesso}
          </div>
        )}
        {mensagemErro && (
          <div className="bg-rose-950/80 border-b border-rose-500/30 px-4 py-2.5 text-xs text-rose-400 flex items-center gap-2">
            <AlertCircle size={15} />
            {mensagemErro}
          </div>
        )}

        {/* Corpo do Modal com Scroll */}
        <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4">
          {/* Seção 1: Título e Tags da Aula */}
          <div className="bg-[#0C0E12] border border-[#1E293B] rounded-lg p-3.5 space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-mono uppercase text-[#C5A059] font-bold block">
                Título Geral da Aula
              </label>
              <input
                type="text"
                value={tituloAula}
                onChange={e => setTituloAula(e.target.value)}
                placeholder="Ex: Aula 00 - Princípios e Organização do Estado"
                className="w-full bg-[#0F172A] border border-[#2D3748] rounded px-3 py-1.5 text-xs sm:text-sm text-white focus:border-[#C5A059] outline-none transition-colors"
              />
            </div>

            {/* Tags da Aula */}
            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] font-mono uppercase text-[#94A3B8] font-semibold flex items-center gap-1.5">
                <TagIcon size={12} className="text-[#C5A059]" /> Tags Gerais da Aula
              </label>
              
              <div className="flex flex-wrap items-center gap-1.5">
                {tagsAula.map(tag => (
                  <span 
                    key={tag}
                    className="inline-flex items-center gap-1 text-[11px] font-mono bg-[#1E293B] text-[#C5A059] px-2 py-0.5 rounded border border-[#2D3748]"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => handleRemoverTagAula(tag)}
                      className="text-slate-400 hover:text-rose-400 ml-0.5 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}

                <div className="inline-flex items-center gap-1">
                  <input
                    type="text"
                    value={novaTagAulaInput}
                    onChange={e => setNovaTagAulaInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        handleAdicionarTagAula();
                      }
                    }}
                    placeholder="+ Tag (Enter)"
                    className="bg-[#0F172A] border border-[#2D3748] rounded px-2 py-0.5 text-xs text-white placeholder-slate-500 w-28 focus:border-[#C5A059] outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAdicionarTagAula}
                    className="p-1 bg-[#1E293B] hover:bg-[#2D3748] text-[#C5A059] rounded cursor-pointer transition-colors"
                    title="Adicionar Tag"
                  >
                    <Plus size={12} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Seção 2: Alternância de Modo (Estruturado vs Markdown) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#1E293B] pb-2">
            <div className="flex items-center space-x-1 bg-[#0C0E12] p-1 rounded-lg border border-[#1E293B] overflow-x-auto">
              <button
                type="button"
                onClick={handleAlternarParaEstruturado}
                className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                  modoAba === 'estruturado' 
                    ? 'bg-[#1E293B] text-[#C5A059] shadow font-bold' 
                    : 'text-[#64748B] hover:text-[#E2E8F0]'
                }`}
              >
                <ListFilter size={13} /> Tópicos ({topicos.length})
              </button>
              <button
                type="button"
                onClick={handleAlternarParaMarkdown}
                className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                  modoAba === 'markdown' 
                    ? 'bg-[#1E293B] text-[#C5A059] shadow font-bold' 
                    : 'text-[#64748B] hover:text-[#E2E8F0]'
                }`}
              >
                <FileText size={13} /> Modo Markdown
              </button>
            </div>

            {modoAba === 'estruturado' && (
              <button
                type="button"
                onClick={handleAdicionarTopico}
                className="w-full sm:w-auto justify-center px-3 py-1.5 bg-[#C5A059]/20 hover:bg-[#C5A059]/30 text-[#C5A059] border border-[#C5A059]/40 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 min-h-[36px]"
              >
                <Plus size={14} /> Novo Tópico
              </button>
            )}
          </div>

          {/* Conteúdo Aba 1: Modo Estruturado */}
          {modoAba === 'estruturado' && (
            <div className="space-y-2.5">
              {topicos.length === 0 ? (
                <div className="bg-[#0C0E12] border border-[#1E293B] rounded-lg p-6 text-center space-y-2">
                  <Sparkles size={24} className="mx-auto text-[#C5A059]/50" />
                  <p className="text-xs text-slate-300 font-semibold">Nenhum tópico cadastrado ainda para esta aula.</p>
                  <p className="text-[11px] text-slate-500">
                    Adicione subtópicos manualmente ou use a aba &quot;Modo Markdown&quot; para colar o sumário de uma só vez.
                  </p>
                  <button
                    type="button"
                    onClick={handleAdicionarTopico}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#C5A059] text-black font-bold text-xs rounded hover:bg-[#C5A059]/90 transition-all cursor-pointer"
                  >
                    <Plus size={14} /> Cadastrar 1º Tópico
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {topicos.map((topico, idx) => (
                    <div 
                      key={topico.id}
                      className="bg-[#0C0E12] border border-[#1E293B] hover:border-[#2D3748] rounded-lg p-3 space-y-2 transition-all"
                    >
                      {/* Linha Principal: Ordem, Reordenar, Checkbox, Título, Páginas, Excluir */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        {/* Controles de Ordem e Conclusão */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleMoverTopico(idx, 'cima')}
                              disabled={idx === 0}
                              className="p-1.5 min-w-[30px] min-h-[30px] sm:min-w-[22px] sm:min-h-[22px] flex items-center justify-center text-slate-500 hover:text-white disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed transition-all touch-manipulation active:scale-90 rounded"
                              title="Mover para cima"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoverTopico(idx, 'baixo')}
                              disabled={idx === topicos.length - 1}
                              className="p-1.5 min-w-[30px] min-h-[30px] sm:min-w-[22px] sm:min-h-[22px] flex items-center justify-center text-slate-500 hover:text-white disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed transition-all touch-manipulation active:scale-90 rounded"
                              title="Mover para baixo"
                            >
                              <ArrowDown size={13} />
                            </button>
                          </div>

                          <span className="w-6 h-6 rounded bg-[#1E293B] text-[#C5A059] font-mono font-bold text-xs flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>

                          <input
                            type="checkbox"
                            checked={!!topico.concluido}
                            onChange={e => handleAtualizarTopico(topico.id, { concluido: e.target.checked })}
                            className="w-5 h-5 sm:w-4 sm:h-4 rounded bg-[#0F172A] border-[#2D3748] text-[#C5A059] accent-[#C5A059] cursor-pointer ml-1 touch-manipulation"
                            title="Marcar como concluído/estudado"
                          />
                        </div>

                        {/* Input Título do Tópico */}
                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            value={topico.titulo}
                            onChange={e => handleAtualizarTopico(topico.id, { titulo: e.target.value })}
                            placeholder="Título do subtópico doutrinário..."
                            className="w-full bg-[#0F172A] border border-[#2D3748] rounded px-2.5 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-base sm:text-xs text-white focus:border-[#C5A059] outline-none"
                          />
                        </div>

                        {/* Faixa de Páginas */}
                        <div className="flex items-center gap-1.5 shrink-0 text-xs text-slate-400 font-mono">
                          <span>pág.</span>
                          <input
                            type="number"
                            min="0"
                            inputMode="numeric"
                            placeholder="Início"
                            value={topico.paginaInicio ?? ''}
                            onChange={e => handleAtualizarTopico(topico.id, { 
                              paginaInicio: e.target.value ? parseInt(e.target.value, 10) : undefined 
                            })}
                            className="w-16 bg-[#0F172A] border border-[#2D3748] rounded px-1.5 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-center text-base sm:text-xs text-white focus:border-[#C5A059] outline-none touch-manipulation"
                          />
                          <span>a</span>
                          <input
                            type="number"
                            min="0"
                            inputMode="numeric"
                            placeholder="Fim"
                            value={topico.paginaFim ?? ''}
                            onChange={e => handleAtualizarTopico(topico.id, { 
                              paginaFim: e.target.value ? parseInt(e.target.value, 10) : undefined 
                            })}
                            className="w-16 bg-[#0F172A] border border-[#2D3748] rounded px-1.5 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-center text-base sm:text-xs text-white focus:border-[#C5A059] outline-none touch-manipulation"
                          />
                        </div>

                        {/* Botão Excluir */}
                        <button
                          type="button"
                          onClick={() => handleRemoverTopico(topico.id)}
                          className="p-2 sm:p-1.5 min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-[#1E293B] rounded transition-colors cursor-pointer shrink-0 touch-manipulation active:scale-95"
                          title="Excluir tópico"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      {/* Sublinha: Tags do Tópico */}
                      <div className="flex flex-wrap items-center gap-1.5 pl-0 sm:pl-10 text-[11px]">
                        {(topico.tags || []).map(tag => (
                          <span 
                            key={tag}
                            className="inline-flex items-center gap-1 font-mono bg-[#1E293B]/70 text-[#C5A059] px-1.5 py-0.2 rounded border border-[#2D3748]/60"
                          >
                            #{tag}
                            <button
                              type="button"
                              onClick={() => handleRemoverTagTopico(topico.id, tag)}
                              className="text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))}

                        <div className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            value={tagInputsTopico[topico.id] || ''}
                            onChange={e => setTagInputsTopico(prev => ({ ...prev, [topico.id]: e.target.value }))}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ',') {
                                e.preventDefault();
                                handleAdicionarTagTopico(topico.id);
                              }
                            }}
                            placeholder="+ tag (Enter)"
                            className="bg-[#0F172A] border border-[#2D3748] rounded px-1.5 py-0.5 text-[10px] text-white placeholder-slate-600 w-24 focus:border-[#C5A059] outline-none font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => handleAdicionarTagTopico(topico.id)}
                            className="p-0.5 bg-[#1E293B] hover:bg-[#2D3748] text-[#C5A059] rounded cursor-pointer"
                          >
                            <Plus size={10} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Conteúdo Aba 2: Modo Markdown */}
          {modoAba === 'markdown' && (
            <div className="space-y-3">
              <div className="bg-[#0C0E12] border border-[#1E293B] rounded-lg p-3 text-xs text-slate-400 space-y-1 font-mono">
                <span className="text-[#C5A059] font-bold block">💡 Formato Suportado pelo Parser:</span>
                <p># Aula {aula.numero.toString().padStart(2, '0')}: Título da Aula</p>
                <p>Tags gerais: tag1, tag2</p>
                <p>- [Páginas 1-15] Título do Tópico 1 #tag1 #tag2</p>
                <p>- [Páginas 16-30] Título do Tópico 2 #tag3</p>
              </div>

              <textarea
                value={markdownText}
                onChange={e => setMarkdownText(e.target.value)}
                rows={12}
                className="w-full bg-[#0C0E12] border border-[#2D3748] rounded-lg p-3 font-mono text-xs text-slate-200 focus:border-[#C5A059] outline-none leading-relaxed resize-y"
                placeholder="# Aula 00: Título...&#10;- [Páginas 1-10] Assunto #tag"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSincronizarMarkdownParaEstruturado}
                  className="w-full sm:w-auto justify-center min-h-[44px] px-4 py-2.5 bg-[#C5A059] hover:bg-[#d6b26a] text-black font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer transition-all shadow-md active:scale-95"
                >
                  <Sparkles size={14} /> Atualizar Tópicos Estruturados a partir do Texto
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé de Ações */}
        <div className="p-4 md:p-5 border-t border-[#1E293B] bg-[#0C0E12]/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="text-xs font-mono text-slate-400 text-center sm:text-left">
            Total de subtópicos: <strong className="text-white">{topicos.length}</strong> · Concluídos: <strong className="text-emerald-400">{topicos.filter(t => t.concluido).length}</strong>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-[#1E293B] hover:bg-[#2D3748] text-slate-300 rounded-lg text-xs font-semibold border border-[#2D3748] transition-colors cursor-pointer text-center min-h-[44px]"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={handleSalvarFinal}
              className="px-5 py-2.5 bg-[#C5A059] hover:bg-[#d6b26a] text-black rounded-lg text-xs font-bold transition-all shadow-lg shadow-[#C5A059]/20 cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 min-h-[44px]"
            >
              <Check size={14} /> Salvar Alterações
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
