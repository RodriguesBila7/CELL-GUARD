import { FormEvent, useState } from 'react';
import { Shield } from 'lucide-react';
import { ApiError } from '../services/api-client';
import { mobiguardApi } from '../services/mobiguard.api';
import { useAuth } from '../stores/auth.context';

type AuthMode = 'login' | 'register' | 'verify' | 'resetRequest' | 'resetConfirm';

export function AuthPage() {
  const { setSession } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);

    try {
      if (mode === 'login') {
        const session = await mobiguardApi.login({ phoneNumber, password });
        setSession(session);
      } else if (mode === 'register') {
        const res = await mobiguardApi.register({
          fullName,
          phoneNumber,
          password,
          ...(email.trim() ? { email: email.trim() } : {}),
        });
        setPhoneNumber(res.user.phoneNumber);
        setInfo(
          'Conta criada. Insira o código OTP enviado para validar o seu número de telefone.',
        );
        setMode('verify');
      } else if (mode === 'verify') {
        const session = await mobiguardApi.verifyPhone({ phoneNumber, code });
        setSession(session);
      } else if (mode === 'resetRequest') {
        const res = await mobiguardApi.requestPasswordReset(phoneNumber);
        setInfo(res.message);
        setMode('resetConfirm');
      } else if (mode === 'resetConfirm') {
        const res = await mobiguardApi.confirmPasswordReset({
          phoneNumber,
          code,
          newPassword: password,
        });
        setInfo(res.message);
        setPassword('');
        setCode('');
        setMode('login');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Não foi possível contactar a API MobiGuard.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    setError(null);
    setInfo(null);
    try {
      const res = await mobiguardApi.resendOtp({
        phoneNumber,
        purpose: mode === 'resetConfirm' ? 'PASSWORD_RESET' : 'PHONE_VERIFICATION',
      });
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao reenviar OTP.');
    }
  };

  return (
    <div className="mg-auth-container">
      <div className="mg-auth-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Shield size={20} color="#1d4ed8" />
          <h1 style={{ margin: 0, fontSize: 18, color: '#0f172a' }}>MobiGuard</h1>
        </div>
        <p style={{ margin: '0 0 18px', fontSize: 13, color: '#475569' }}>
          Plataforma de Protecção e Recuperação de Dispositivos Móveis
        </p>

        {error && <div className="mg-alert mg-alert-error">{error}</div>}
        {info && <div className="mg-alert mg-alert-info">{info}</div>}

        <form onSubmit={(e) => void handleSubmit(e)}>
          {mode === 'register' && (
            <div className="mg-field">
              <label className="mg-label">Nome completo</label>
              <input
                className="mg-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
                placeholder="Ex.: Ana Mondlane"
              />
            </div>
          )}

          <div className="mg-field">
            <label className="mg-label">Número de telefone</label>
            <input
              className="mg-input"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              required
              placeholder="+258841234567"
            />
          </div>

          {mode === 'register' && (
            <div className="mg-field">
              <label className="mg-label">E-mail (opcional)</label>
              <input
                className="mg-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ana@exemplo.mz"
              />
            </div>
          )}

          {(mode === 'verify' || mode === 'resetConfirm') && (
            <div className="mg-field">
              <label className="mg-label">Código OTP (6 dígitos)</label>
              <input
                className="mg-input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                pattern="\d{6}"
                placeholder="000000"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register' || mode === 'resetConfirm') && (
            <div className="mg-field">
              <label className="mg-label">
                {mode === 'resetConfirm' ? 'Nova palavra-passe' : 'Palavra-passe'}
              </label>
              <input
                className="mg-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'login' ? 1 : 8}
              />
            </div>
          )}

          <button
            type="submit"
            className="mg-btn mg-btn-primary"
            style={{ width: '100%', marginTop: 8 }}
            disabled={busy}
          >
            {busy
              ? 'A processar...'
              : mode === 'login'
                ? 'Entrar'
                : mode === 'register'
                  ? 'Criar conta'
                  : mode === 'verify'
                    ? 'Verificar telefone'
                    : mode === 'resetRequest'
                      ? 'Solicitar código'
                      : 'Actualizar palavra-passe'}
          </button>
        </form>

        <div
          style={{
            marginTop: 16,
            paddingTop: 14,
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          {mode !== 'login' ? (
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              onClick={() => {
                setError(null);
                setMode('login');
              }}
            >
              Voltar ao login
            </button>
          ) : (
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              onClick={() => {
                setError(null);
                setMode('register');
              }}
            >
              Criar conta
            </button>
          )}

          {(mode === 'verify' || mode === 'resetConfirm') && (
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              onClick={() => void handleResendOtp()}
            >
              Reenviar OTP
            </button>
          )}

          {mode === 'login' && (
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              onClick={() => {
                setError(null);
                setMode('resetRequest');
              }}
            >
              Recuperar acesso
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
