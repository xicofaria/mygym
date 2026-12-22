import assert from "node:assert/strict";
import test from "node:test";
import {
  emailRule,
  fieldErrors,
  nameRule,
  newPasswordRule,
} from "../../src/lib/field-rules";

const rules = { name: nameRule, email: emailRule, password: newPasswordRule };

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

test("assinala só os campos inválidos, pela ordem do formulário", () => {
  const errors = fieldErrors(form({ email: "a@b", password: "curta" }), rules);
  assert.deepEqual(Object.keys(errors), ["name", "email", "password"]);
  assert.deepEqual(
    Object.keys(fieldErrors(form({ name: "Ana", email: "a@b.pt", password: "curta" }), rules)),
    ["password"],
  );
});

test("aceita os espaços à volta que o servidor também remove", () => {
  assert.equal(emailRule(" ana@exemplo.pt "), null);
  assert.equal(newPasswordRule("12345678"), null);
});
