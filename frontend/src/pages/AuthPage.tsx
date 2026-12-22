import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { login, register } from '../auth/api';
import { ApiError } from '../api/client';
import { currentUserKey, useCurrentUser } from '../auth/useCurrentUser';

interface AuthPageProps {
  mode: 'login' | 'register';
}

export default function AuthPage({ mode }: AuthPageProps) {
  const isRegistration = mode === 'register';
  const currentUser = useCurrentUser();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = typeof location.state?.returnTo === 'string' && /^\/flights\/\d+\/booking\?/.test(location.state.returnTo) ? location.state.returnTo : '/account';
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const mutation = useMutation({
    mutationFn: () => isRegistration
      ? register({ firstName, lastName, email, password })
      : login({ email, password }),
    onSuccess: async (user) => {
      await queryClient.cancelQueries({ queryKey: currentUserKey });
      await queryClient.cancelQueries({ queryKey: ['admin'] });
      queryClient.removeQueries({ queryKey: ['admin'] });
      queryClient.setQueryData(currentUserKey, user);
      navigate(returnTo, { replace: true });
    },
  });

  if (currentUser.isPending) return <p>Проверяем сессию…</p>;
  if (currentUser.data) return <Navigate to={returnTo} replace />;

  const fieldErrors = mutation.error instanceof ApiError ? mutation.error.fieldErrors : {};
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mutation.isPending) mutation.mutate();
  }

  return (
    <section className="auth-card" aria-labelledby="auth-title">
      <h1 id="auth-title">{isRegistration ? 'Создать аккаунт' : 'Войти в SkyBook'}</h1>
      <form onSubmit={handleSubmit}>
        {isRegistration && (
          <div className="form-row">
            <label>
              Имя
              <input value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" required maxLength={80} />
              {fieldErrors.firstName && <span className="field-error">{fieldErrors.firstName[0]}</span>}
            </label>
            <label>
              Фамилия
              <input value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" required maxLength={80} />
              {fieldErrors.lastName && <span className="field-error">{fieldErrors.lastName[0]}</span>}
            </label>
          </div>
        )}
        <label>
          Электронная почта
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required maxLength={254} />
          {fieldErrors.email && <span className="field-error">{fieldErrors.email[0]}</span>}
        </label>
        <label>
          Пароль
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isRegistration ? 'new-password' : 'current-password'} required minLength={isRegistration ? 8 : undefined} />
          {fieldErrors.password && <span className="field-error">{fieldErrors.password[0]}</span>}
          {isRegistration && !fieldErrors.password && <small>Не менее 8 символов</small>}
        </label>
        {mutation.isError && (
          <p className="form-error" role="alert">
            {mutation.error instanceof ApiError ? mutation.error.message : 'Не удалось подключиться к серверу. Попробуйте ещё раз.'}
          </p>
        )}
        <button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Подождите…' : isRegistration ? 'Зарегистрироваться' : 'Войти'}
        </button>
      </form>
      <p className="auth-switch">
        {isRegistration ? 'Уже есть аккаунт? ' : 'Ещё нет аккаунта? '}
        <Link to={isRegistration ? '/login' : '/register'} state={location.state}>{isRegistration ? 'Войти' : 'Зарегистрироваться'}</Link>
      </p>
    </section>
  );
}
