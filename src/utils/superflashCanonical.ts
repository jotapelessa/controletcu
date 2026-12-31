/**
 * Mapeamento Canônico Imutável dos 17 Baralhos L2 do SuperFlash TCU (Android FSRS-5).
 * Espelhado rigorosamente a partir de TcuMateriaMapper.kt do aplicativo mobile nativo.
 */

export interface SuperFlashMateriaDef {
  canonicalId: string;
  nome: string;
  sigla: string;
}

export const SUPERFLASH_CANONICAL_L2: Record<string, SuperFlashMateriaDef> = {
  controle_externo: {
    canonicalId: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX'
  },
  dir_constitucional: {
    canonicalId: 'dir_constitucional',
    nome: 'Direito Constitucional',
    sigla: 'CONST'
  },
  dir_administrativo: {
    canonicalId: 'dir_administrativo',
    nome: 'Direito Administrativo',
    sigla: 'ADM'
  },
  auditoria_gov: {
    canonicalId: 'auditoria_gov',
    nome: 'Auditoria Governamental',
    sigla: 'AUD'
  },
  afo_dir_financeiro: {
    canonicalId: 'afo_dir_financeiro',
    nome: 'Administração Financeira e Orçamentária - AFO',
    sigla: 'AFO'
  },
  contabilidade_publica: {
    canonicalId: 'contabilidade_publica',
    nome: 'Contabilidade Pública',
    sigla: 'CPB'
  },
  contabilidade_geral: {
    canonicalId: 'contabilidade_geral',
    nome: 'Contabilidade Geral',
    sigla: 'CGE'
  },
  analise_dados_ti: {
    canonicalId: 'analise_dados_ti',
    nome: 'Análise de Dados e TI',
    sigla: 'TI'
  },
  economia_setor_p: {
    canonicalId: 'economia_setor_p',
    nome: 'Economia do Setor Público',
    sigla: 'ECO'
  },
  portugues_redacao: {
    canonicalId: 'portugues_redacao',
    nome: 'Língua Portuguesa',
    sigla: 'POR'
  },
  lingua_inglesa: {
    canonicalId: 'lingua_inglesa',
    nome: 'Língua Inglesa',
    sigla: 'ING'
  },
  raciocinio_logico: {
    canonicalId: 'raciocinio_logico',
    nome: 'Raciocínio Lógico e Quantitativo',
    sigla: 'RLM'
  },
  estatistica: {
    canonicalId: 'estatistica',
    nome: 'Estatística',
    sigla: 'EST'
  },
  direito_civil: {
    canonicalId: 'direito_civil',
    nome: 'Direito Civil',
    sigla: 'CIV'
  },
  direito_processual_civil: {
    canonicalId: 'direito_processual_civil',
    nome: 'Direito Processual Civil',
    sigla: 'CPC'
  },
  direito_penal: {
    canonicalId: 'direito_penal',
    nome: 'Direito Penal',
    sigla: 'PEN'
  },
  administracao_publica: {
    canonicalId: 'administracao_publica',
    nome: 'Administração Pública',
    sigla: 'PUB'
  }
};

export function getSuperFlashCanonical(idOrSigla: string): SuperFlashMateriaDef | null {
  if (!idOrSigla) return null;
  const raw = String(idOrSigla).trim().toLowerCase();
  
  if (SUPERFLASH_CANONICAL_L2[raw]) {
    return SUPERFLASH_CANONICAL_L2[raw];
  }
  
  // Busca por sigla ou match flexível
  const found = Object.values(SUPERFLASH_CANONICAL_L2).find(def => 
    def.sigla.toLowerCase() === raw ||
    def.canonicalId.toLowerCase() === raw ||
    (raw === 'con' && def.sigla === 'CONST')
  );
  
  return found || null;
}
