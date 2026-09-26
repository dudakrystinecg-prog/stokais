import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api, lerErro } from '../api/client.js';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';
import Logo from '../components/Logo.jsx';

/** TELA DE LOGIN E CADASTRO */
export default function Entrar() {
  const [params] = useSearchParams();
  const [modoCadastro, setModoCadastro] = useState(params.get('novo') === '1');
  const [form, setForm] = useState({
    nome: '',
    email: '',
    senha: '',
    nomeLoja: '',
    whatsapp: '',
    codigoIndicacao: params.get('indicacao') || '',
    // Um link com ?convite=CODIGO já chega com o código preenchido.
    codigoConvite: params.get('convite') || '',
  });
  // 'aberto' | 'convite' | 'fechado' — quem decide é o servidor (variável CADASTRO_ABERTO).
  const [situacaoCadastro, setSituacaoCadastro] = useState(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const { entrar, cadastrar } = useAuth();
  const navegar = useNavigate();

  useEffect(() => {
    api
      .get('/publico/cadastro')
      .then(({ data }) => setSituacaoCadastro(data.situacao))
      .catch(() => setSituacaoCadastro('convite')); // na dúvida, pede o código
  }, []);

  const pedeConvite = modoCadastro && situacaoCadastro === 'convite';
  const cadastroFechado = modoCadastro && situacaoCadastro === 'fechado';

  const mudar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  const enviar = async (e) => {
    e.preventDefault();
    setErro('');
    setEnviando(true);

    try {
      if (modoCadastro) {
        await cadastrar(form);
      } else {
        await entrar(form.email, form.senha);
      }
      navegar('/painel', { replace: true });
    } catch (e2) {
      setErro(lerErro(e2));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="tela-entrada">
      <div className="caixa-entrada">
        <div className="entrada-topo">
          <Logo />
          <h1>{modoCadastro ? 'Crie sua conta' : 'Acesse sua conta'}</h1>
          <p>
            {modoCadastro
              ? 'Controle total do seu estoque, vendas e lucros.'
              : 'Seu estoque, suas vendas e seus lucros em um só lugar.'}
          </p>
        </div>

        <div className="cartao">
          <Aviso tipo="erro">{erro}</Aviso>

          {modoCadastro && form.codigoIndicacao && (
            <Aviso tipo="sucesso">Código de indicação {form.codigoIndicacao} aplicado.</Aviso>
          )}

          {pedeConvite && (
            <p className="dica" style={{ marginBottom: 14 }}>
              O Stokais está em fase de testes. Para criar sua conta, use o código de convite que
              você recebeu.
            </p>
          )}

          {cadastroFechado && (
            <Aviso tipo="alerta">Os cadastros estão fechados no momento. Se você já tem conta, é só entrar.</Aviso>
          )}

          <form onSubmit={enviar}>
            {pedeConvite && (
              <div className="campo">
                <label htmlFor="convite">Código de convite</label>
                <input
                  id="convite"
                  value={form.codigoConvite}
                  onChange={mudar('codigoConvite')}
                  placeholder="Digite o código que você recebeu"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </div>
            )}

            {modoCadastro && (
              <div className="campo">
                <label htmlFor="nome">Seu nome</label>
                <input id="nome" value={form.nome} onChange={mudar('nome')} placeholder="Maria Silva" required />
              </div>
            )}

            <div className="campo">
              <label htmlFor="email">E-mail</label>
              <input
                id="email"
                type="email"
                value={form.email}
                onChange={mudar('email')}
                placeholder="voce@email.com"
                autoComplete="email"
                required
              />
            </div>

            <div className="campo">
              <label htmlFor="senha">Senha</label>
              <input
                id="senha"
                type="password"
                value={form.senha}
                onChange={mudar('senha')}
                placeholder={modoCadastro ? 'Mínimo 8 caracteres' : 'Sua senha'}
                autoComplete={modoCadastro ? 'new-password' : 'current-password'}
                minLength={modoCadastro ? 8 : undefined}
                required
              />
            </div>

            {modoCadastro && (
              <>
                <div className="campo">
                  <label htmlFor="loja">Nome do negócio</label>
                  <input id="loja" value={form.nomeLoja} onChange={mudar('nomeLoja')} placeholder="Ex: Loja da Maria" />
                  <p className="dica">Aparece no seu catálogo. Pode mudar depois.</p>
                </div>

                <div className="campo">
                  <label htmlFor="whats">WhatsApp</label>
                  <input id="whats" value={form.whatsapp} onChange={mudar('whatsapp')} placeholder="(11) 99999-9999" />
                </div>

                {!params.get('indicacao') && (
                  <div className="campo">
                    <label htmlFor="codigo">Código de indicação (opcional)</label>
                    <input
                      id="codigo"
                      value={form.codigoIndicacao}
                      onChange={mudar('codigoIndicacao')}
                      placeholder="Se alguém te indicou"
                    />
                  </div>
                )}
              </>
            )}

            <button type="submit" className="btn btn-primario btn-bloco" disabled={enviando || cadastroFechado}>
              {enviando ? 'Aguarde...' : modoCadastro ? 'Criar conta' : 'Entrar'}
            </button>
          </form>
        </div>

        <div className="alternar-entrada">
          {modoCadastro ? 'Já tem conta? ' : 'Ainda não tem conta? '}
          <button
            onClick={() => {
              setModoCadastro((v) => !v);
              setErro('');
            }}
          >
            {modoCadastro ? 'Entrar' : 'Criar conta grátis'}
          </button>
        </div>

        <div className="selos-seguranca">
          <span>
            <Icone nome="cadeado" /> Senha protegida
          </span>
          <span>
            <Icone nome="escudo" /> Seus custos são privados
          </span>
        </div>
      </div>
    </div>
  );
}
