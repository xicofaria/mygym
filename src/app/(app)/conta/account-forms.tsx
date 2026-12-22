"use client";

import { useState } from "react";
import { FormError, FormField, useFieldErrors } from "@/components/form-field";
import {
  currentPasswordRule,
  deleteWordRule,
  emailRule,
  nameRule,
  newPasswordRule,
} from "@/lib/field-rules";
import { useFormAction } from "@/lib/use-action";
import {
  changeEmail,
  changePassword,
  deleteAccount,
  setWeeklyReport,
  updateName,
  type AccountState,
} from "./actions";

const initial: AccountState = { error: null };
const nameRules = { name: nameRule };
const passwordRules = {
  currentPassword: currentPasswordRule,
  newPassword: newPasswordRule,
};
const emailRules = { newEmail: emailRule, password: currentPasswordRule };
const deleteRules = { confirm: deleteWordRule, password: currentPasswordRule };
const onFailure = (error: string): AccountState => ({ error });

function Feedback({ state }: { state: AccountState }) {
  if (state.error) return <FormError message={state.error} />;
  if (state.ok)
    return (
      <p role="status" className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
        {state.ok}
      </p>
    );
  return null;
}

export function AccountForms({
  name,
  email,
  emailVerified,
  weeklyReport,
}: {
  name: string;
  email: string;
  emailVerified: boolean;
  weeklyReport: boolean;
}) {
  const nameForm = useFormAction(updateName, initial, onFailure);
  const pwForm = useFormAction(changePassword, initial, onFailure);
  const emailForm = useFormAction(changeEmail, initial, onFailure);
  const reportForm = useFormAction(setWeeklyReport, initial, onFailure);
  const deleteForm = useFormAction(deleteAccount, initial, onFailure);
  const nameFields = useFieldErrors(nameRules);
  const pwFields = useFieldErrors(passwordRules);
  const emailFields = useFieldErrors(emailRules);
  const deleteFields = useFieldErrors(deleteRules);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="mt-4 flex flex-col gap-6">
      <form {...nameFields.formProps(nameForm.submit)} className="card flex flex-col gap-3">
        <FormField
          name="name"
          id="account-name"
          label="Nome"
          maxLength={80}
          defaultValue={name}
          error={nameFields.errors.name}
        />
        <Feedback state={nameForm.state} />
        <button type="submit" className="btn-primary" disabled={nameForm.pending}>
          {nameForm.pending ? "A guardar…" : "Guardar nome"}
        </button>
      </form>

      <form {...pwFields.formProps(pwForm.submit)} className="card flex flex-col gap-3">
        <h2 className="font-semibold">Palavra-passe</h2>
        <FormField
          name="currentPassword"
          id="current-password"
          label="Palavra-passe atual"
          type="password"
          autoComplete="current-password"
          error={pwFields.errors.currentPassword}
        />
        <FormField
          name="newPassword"
          id="new-password"
          label="Nova palavra-passe"
          type="password"
          autoComplete="new-password"
          maxLength={256}
          hint="Mínimo 8 caracteres."
          error={pwFields.errors.newPassword}
        />
        <Feedback state={pwForm.state} />
        <button type="submit" className="btn-primary" disabled={pwForm.pending}>
          {pwForm.pending ? "A guardar…" : "Alterar palavra-passe"}
        </button>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Termina a sessão em todos os outros dispositivos.
        </p>
      </form>

      <form onSubmit={reportForm.submit} className="card flex flex-col gap-3">
        <h2 className="font-semibold">Relatório semanal</h2>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0"
            name="enabled"
            defaultChecked={weeklyReport}
          />
          Receber o resumo semanal (treinos, recordes e calorias) por email.
        </label>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Desativado por predefinição — só recebes o email se o ativares aqui.
          Mesmo ativado, o envio depende de o servidor ter email configurado e
          de o teu endereço estar confirmado.
        </p>
        <Feedback state={reportForm.state} />
        <button type="submit" className="btn-ghost self-start" disabled={reportForm.pending}>
          {reportForm.pending ? "A guardar…" : "Guardar preferência"}
        </button>
      </form>

      <form {...emailFields.formProps(emailForm.submit)} className="card flex flex-col gap-3">
        <h2 className="font-semibold">Email</h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {email}
          {emailVerified ? " · verificado" : " · não verificado"}
        </p>
        <FormField
          name="newEmail"
          id="new-email"
          label="Novo email"
          type="email"
          autoComplete="email"
          maxLength={254}
          error={emailFields.errors.newEmail}
        />
        <FormField
          name="password"
          id="email-password"
          label="Palavra-passe atual"
          type="password"
          autoComplete="current-password"
          error={emailFields.errors.password}
        />
        <Feedback state={emailForm.state} />
        <button type="submit" className="btn-primary" disabled={emailForm.pending}>
          {emailForm.pending ? "A guardar…" : "Alterar email"}
        </button>
      </form>

      <div className="card flex flex-col gap-3 border-red-200 dark:border-red-900/60">
        <h2 className="font-semibold text-red-700 dark:text-red-400">
          Eliminar conta
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          Apaga a conta e <strong>todos</strong> os dados: treinos, séries,
          planeamentos, medidas, produtos e consumos de calorias, favoritos e
          histórico de IA. É irreversível. Os rascunhos guardados neste
          dispositivo podem permanecer; podes limpá-los nas definições do
          navegador.
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            className="btn-ghost self-start text-red-700 dark:text-red-400"
            onClick={() => setConfirmDelete(true)}
          >
            Quero eliminar a minha conta
          </button>
        ) : (
          <form {...deleteFields.formProps(deleteForm.submit)} className="flex flex-col gap-3">
            <FormField
              name="confirm"
              id="confirm-delete"
              label="Escreve ELIMINAR para confirmar"
              placeholder="ELIMINAR"
              autoComplete="off"
              error={deleteFields.errors.confirm}
            />
            <FormField
              name="password"
              id="delete-password"
              label="Palavra-passe atual"
              type="password"
              autoComplete="current-password"
              error={deleteFields.errors.password}
            />
            <Feedback state={deleteForm.state} />
            <div className="flex gap-2">
              <button
                type="submit"
                className="btn-primary flex-1 bg-red-600 hover:bg-red-700"
                disabled={deleteForm.pending}
              >
                {deleteForm.pending ? "A eliminar…" : "Eliminar definitivamente"}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setConfirmDelete(false)}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
