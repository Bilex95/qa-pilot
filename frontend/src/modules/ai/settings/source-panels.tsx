"use client";

import { useState, type FormEvent } from "react";

import { IconRefresh, IconTrash } from "@/components/icons";
import { Button, DANGER_FILL, Spinner } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Banner } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { isApiError } from "@/lib/api/errors";
import { timeAgo } from "@/modules/bugs/schemas";

import { providerName } from "../labels";
import { useProviderActions, type Provider, type ProviderIn } from "../settings-hooks";

const NAMES: ProviderIn["provider"][] = ["anthropic", "openai", "gemini", "openai_compatible"];
const NO_ANSWER = "The server did not respond. Check your connection and try again.";

/** "Choose the AI" and, for the workspace's own key, the form or the saved key (REQ-088 to REQ-092). The key is never read back. */
export function SourcePanels({ provider }: { provider: Provider }) {
  const toast = useToast();
  const { save, remove, test } = useProviderActions();
  const saved = provider.mode === "own_key";
  const [own, setOwn] = useState(saved);
  const [replacing, setReplacing] = useState(false);
  const [asking, setAsking] = useState(false);
  const form = own && (!saved || replacing);

  function chooseDefault() {
    if (saved) setAsking(true);
    else setOwn(false);
  }

  function deleteKey() {
    remove.mutate(undefined, {
      onSuccess: () => {
        setAsking(false);
        setOwn(false);
        setReplacing(false);
        test.reset();
        toast("Key deleted");
      },
      onError: () => { setAsking(false); toast(NO_ANSWER); },
    });
  }

  return (
    <>
      <section className="panel" data-panel="source">
        <div className="panel-head"><h2>Choose the AI</h2></div>
        <div className="panel-body stack">
          <fieldset className="ai-choices">
            <legend>Which AI does this workspace use?</legend>
            <label className="ai-choice">
              <input type="radio" name="ai-source" checked={!own} onChange={chooseDefault} />
              <span><b>QA Pilot default AI</b><span className="small">Runs on a free provider. Gemini answers first and Groq is the backup. Free, with the daily limits below.</span></span>
            </label>
            <label className="ai-choice">
              <input type="radio" name="ai-source" checked={own} onChange={() => setOwn(true)} />
              <span><b>Bring your own key</b><span className="small">Anthropic, OpenAI, Gemini or an OpenAI compatible provider. Billed by your provider.</span></span>
            </label>
          </fieldset>
          {own ? null : <Banner kind="info">The free provider may use data to improve its products. Use demo or non sensitive data only on QA Pilot default AI.</Banner>}
          <Banner kind="info">
            <b>Fallback rule.</b> A workspace with its own key falls back only to providers it configured. If that provider fails, AI shows
            the manual fallback and your text is never sent to a provider you did not choose. QA Pilot default AI uses Gemini first, then Groq.
          </Banner>
        </div>
      </section>

      {own ? (
        <section className="panel" data-panel="key">
          <div className="panel-head"><h2>{form ? "Add your key" : "Your saved key"}</h2></div>
          <div className="panel-body">
            {form ? (
              <KeyForm
                provider={provider}
                pending={save.isPending}
                onCancel={() => { setReplacing(false); setOwn(saved); }}
                onSave={(body, onError) => save.mutate(body, {
                  onSuccess: () => { setReplacing(false); test.reset(); save.reset(); toast("Key saved"); },
                  onError,
                })}
              />
            ) : (
              <div className="stack">
                <dl className="ai-facts">
                  <dt>Provider</dt><dd>{providerName(provider.provider)}</dd>
                  <dt>Model</dt><dd className="mono">{provider.model}</dd>
                  {provider.base_url ? <><dt>Base URL</dt><dd className="mono">{provider.base_url}</dd></> : null}
                  <dt>Key</dt>
                  <dd>
                    <span className="ai-dots" aria-hidden="true">••••••••{provider.key_last4}</span>
                    <span className="sr-only">ending in {provider.key_last4}</span> <span className="muted small">(last 4 characters)</span>
                  </dd>
                  <dt>Last test</dt>
                  <dd>{provider.last_test_at ? `${provider.last_test_status === "ok" ? "Worked" : `Failed (${provider.last_test_status})`}, ${timeAgo(provider.last_test_at)}` : "Not tested yet"}</dd>
                </dl>
                {test.isPending ? (
                  <div role="status"><Banner kind="info">Testing the connection. This takes up to 10 seconds.</Banner></div>
                ) : test.isSuccess ? (
                  <div role="status"><Banner kind="ok"><b>The connection works.</b> This test does not count against your daily limit.</Banner></div>
                ) : test.isError ? (
                  <Banner kind="error">
                    {isApiError(test.error, "provider_test_failed")
                      ? <><b>The test failed: {String((test.error.details as { reason?: string } | undefined)?.reason ?? "error")}.</b> Check the key and the model, then test again. The key itself is never shown in this message.</>
                      : <>{isApiError(test.error) ? test.error.message : NO_ANSWER}</>}
                  </Banner>
                ) : null}
                <div className="row">
                  <Button disabled={test.isPending} onClick={() => test.mutate()}>
                    {test.isPending ? <Spinner /> : <IconRefresh />}{test.isPending ? "Testing connection" : "Test connection"}
                  </Button>
                  <Button onClick={() => { test.reset(); setReplacing(true); }}>Replace key</Button>
                  <Button variant="danger" onClick={() => setAsking(true)}><IconTrash />Delete key</Button>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {asking ? (
        <Dialog
          title="Delete the saved key?"
          onClose={() => setAsking(false)}
          footer={
            <>
              <Button onClick={() => setAsking(false)}>Cancel</Button>
              <Button variant="primary" style={DANGER_FILL} disabled={remove.isPending} onClick={deleteKey}>
                {remove.isPending ? <Spinner /> : null}Delete key
              </Button>
            </>
          }
        >
          <div className="modal-body">
            <p>The key is removed from QA Pilot. This workspace goes back to QA Pilot default AI on the free provider. You can add a key again later.</p>
            <p className="small muted">Nothing already saved in your bugs or tests changes.</p>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

type Errors = Partial<Record<"model" | "base_url" | "api_key" | "form", string>>;

function KeyForm({ provider, pending, onSave, onCancel }: {
  provider: Provider;
  pending: boolean;
  onSave: (body: ProviderIn, onError: (err: unknown) => void) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState<ProviderIn["provider"]>(provider.provider ?? "anthropic");
  const [model, setModel] = useState(provider.model ?? "");
  const [url, setUrl] = useState(provider.base_url ?? "");
  const [key, setKey] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const compatible = name === "openai_compatible";

  function submit(e: FormEvent) {
    e.preventDefault();
    const found: Errors = {};
    if (!model.trim()) found.model = "Type the model name.";
    if (compatible && !url.trim()) found.base_url = "Type the base URL of your provider.";
    if (key.trim().length < 8) found.api_key = "Paste the key from your provider (at least 8 characters).";
    setErrors(found);
    if (Object.keys(found).length) return;
    onSave({ provider: name, model: model.trim(), api_key: key.trim(), base_url: compatible ? url.trim() : null }, (err) => {
      if (!isApiError(err)) return setErrors({ form: NO_ANSWER });
      const fields = err.fieldErrors();
      setErrors(fields.base_url || fields.model || fields.api_key
        ? { base_url: fields.base_url, model: fields.model, api_key: fields.api_key }
        : { form: err.message });
    });
  }

  return (
    <form className="stack" onSubmit={submit} noValidate aria-busy={pending}>
      {errors.form ? <Banner kind="error">{errors.form}</Banner> : null}
      <div className="grid g2">
        <Field id="sai-prov" label="Provider">
          {(a) => (
            <Select {...a} value={name} onChange={(e) => setName(e.target.value as ProviderIn["provider"])}>
              {NAMES.map((n) => <option key={n} value={n}>{providerName(n)}</option>)}
            </Select>
          )}
        </Field>
        <Field id="sai-model" label="Model" error={errors.model} hint="The model name exactly as your provider writes it.">
          {(a) => <Input {...a} className="mono" value={model} maxLength={80} autoComplete="off" onChange={(e) => setModel(e.target.value)} />}
        </Field>
      </div>
      {compatible ? (
        <Field id="sai-base" label="Base URL" error={errors.base_url} hint="Required for OpenAI compatible providers. Must use https and a public address.">
          {(a) => <Input {...a} className="mono" type="url" value={url} maxLength={300} autoComplete="off" onChange={(e) => setUrl(e.target.value)} />}
        </Field>
      ) : null}
      <Field id="sai-key" label="API key" error={errors.api_key}
        hint="The key is encrypted when saved and never shown again, only its last 4 characters. It is used only by this workspace.">
        {(a) => <Input {...a} className="mono" type="password" value={key} maxLength={500} autoComplete="off" onChange={(e) => setKey(e.target.value)} />}
      </Field>
      <div className="row">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? <><Spinner />Saving</> : "Save key"}</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
