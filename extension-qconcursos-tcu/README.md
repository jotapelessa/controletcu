# 🦊 TCU Auditor - Integrador QConcursos (v1.9.0 - Seletores Nativos Tailwind)

Extensão para o navegador **Mozilla Firefox** com **Seletores Oficiais Calibrados para o layout Tailwind do QConcursos**, **Detecção Multimodal Tripla (CSS + Cor Computada + Semântica)**, **Element Picker Interativo (estilo AdBlock)** tanto na **Barra Flutuante (HUD)** quanto na **Janela Popup**, captura do **número real da questão** (`Q123456`), extração de disciplina/assunto e integração com `http://tcu.local` e **Supabase**.

---

## 🚀 Novidades da Versão 1.9.0

1. **Seletores Oficiais Nativos do QConcursos:**
   - 📌 **Questão ID**: `div.print-hidden > div.flex > a.text-xs` (captura direta do código público `Q...`)
   - 📚 **Disciplina**: `ol.text-muted-foreground > li.inline-flex > a.hover:text-foreground` (1º nó do breadcrumb oficial)
   - 📝 **Assunto**: `li.inline-flex > span.flex > a.text-foreground` (nó final ativo do breadcrumb com o assunto real)
   - ✅ **Acerto**: `div.flex > div.flex > span.text-sm` [cor: verde]
   - ❌ **Erro**: `div.print-hidden > div.flex > div.flex` [cor: vermelho]
2. **Reconhecimento Automático de Cards com `div.print-hidden`:**
   - O detector de questões agora reconhece os cards nativos do QConcursos mesmo antes do usuário clicar em responder.
3. **Validação Cromática com Tolerância Específica do Tailwind:**
   - Detecta as cores `emerald-500` / `green-600` e `red-500` / `red-600` renderizadas pelo Tailwind CSS.
4. **Restauração Padrão Inteligente:**
   - O botão "Redefinir" na aba de configurações restaura exatamente este conjunto oficial calibrado.

---

## 🛠️ Como Atualizar no Firefox

1. Acesse no Firefox: **`about:debugging#/runtime/this-firefox`**
2. Localize **TCU Auditor - Integrador QConcursos** e clique em **"Recarregar"** (ou "Remover" e selecione o arquivo `manifest.json` em `/Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/extension-qconcursos-tcu/manifest.json`).
3. Dê **F5** no QConcursos:
   - A barra exibirá **`⚡ TCU AUDITOR v1.9.0`**.
   - Resolva uma questão e veja a captura automática e imediata no HUD e no Popup!
