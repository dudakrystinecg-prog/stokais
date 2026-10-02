import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
    aceiteLegal: false,
  });
  // 'aberto' | 'convite' | 'fechado' — quem decide é o servidor (variável CADASTRO_ABERTO).
  const [situacaoCadastro, setSituacaoCadastro] = useState(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [desafio2FA, setDesafio2FA] = useState('');
  const [codigo2FA, setCodigo2FA] = useState('');

  const { entrar, confirmar2FA, cadastrar } = useAuth();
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
      if (desafio2FA) {
        await confirmar2FA(desafio2FA, codigo2FA);
      } else if (modoCadastro) {
        await cadastrar(form);
      } else {
        const resultado = await entrar(form.email, form.senha);
        if (resultado.requer2FA) {
          setDesafio2FA(resultado.desafio);
          setCodigo2FA('');
          return;
        }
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
          <h1>{desafio2FA ? 'Confirme sua identidade' : modoCadastro ? 'Crie sua conta' : 'Acesse sua conta'}</h1>
          <p>
            {desafio2FA
              ? 'Digite o código do aplicativo autenticador ou um código de recuperação.'
              : modoCadastro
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
            {desafio2FA && (
              <div className="campo">
                <label htmlFor="codigo2fa">Código de verificação</label>
                <input
                  id="codigo2fa"
                  value={codigo2FA}
                  onChange={(e) => setCodigo2FA(e.target.value.toUpperCase())}
                  placeholder="000000 ou código de recuperação"
                  autoComplete="one-time-code"
                  autoCapitalize="characters"
                  spellCheck={false}
                  autoFocus
                  required
                />
              </div>
            )}

            {!desafio2FA && <>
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
                <label className="aceite-legal">
                  <input
                    type="checkbox"
                    checked={form.aceiteLegal}
                    onChange={(e) => setForm((atual) => ({ ...atual, aceiteLegal: e.target.checked }))}
                    required
                  />
                  <span>Tenho 18 anos ou mais e li e aceito os <Link to="/termos" target="_blank" rel="noreferrer">Termos de Uso</Link> e a <Link to="/privacidade" target="_blank" rel="noreferrer">Política de Privacidade</Link>.</span>
                </label>
              </>
            )}
            </>}

            <button type="submit" className="btn btn-primario btn-bloco" disabled={enviando || cadastroFechado || (modoCadastro && !form.aceiteLegal)}>
              {enviando ? 'Aguarde...' : desafio2FA ? 'Verificar e entrar' : modoCadastro ? 'Criar conta' : 'Entrar'}
            </button>
            {desafio2FA && (
              <button type="button" className="btn btn-fantasma btn-bloco" onClick={() => { setDesafio2FA(''); setCodigo2FA(''); setErro(''); }}>
                Voltar e usar outra conta
              </button>
            )}
          </form>
        </div>

        {!desafio2FA && <div className="alternar-entrada">
          {modoCadastro ? 'Já tem conta? ' : 'Ainda não tem conta? '}
          <button
            onClick={() => {
              setModoCadastro((v) => !v);
              setDesafio2FA('');
              setErro('');
            }}
          >
            {modoCadastro ? 'Entrar' : 'Criar conta grátis'}
          </button>
        </div>}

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
