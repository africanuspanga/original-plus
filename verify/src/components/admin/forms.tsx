"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Eye, EyeOff, Loader2 } from "lucide-react";
import {
  activateLabels, batchAction, changePassword, createBatch, createProduct, login, makeLabels, sendTestSms, updateProduct,
  type FormState,
} from "@/app/admin/actions";
import { buttonClass, inputClass, labelClass } from "./ui";

export function Notice({ state }: { state: FormState }) {
  if (!state?.error && !state?.done) return null;
  return (
    <p role={state.error ? "alert" : "status"}
      className={`rounded-[10px] px-3.5 py-2.5 text-[14px] ${state.error ? "bg-bad-wash text-bad-ink" : "bg-good-wash text-good-ink"}`}>
      {state.error ?? state.done}
    </p>
  );
}

function Submit({ busy, children, kind = "gold", className = "" }: { busy: boolean; children: React.ReactNode; kind?: "gold" | "ink" | "line"; className?: string }) {
  return (
    <button type="submit" disabled={busy} className={`${buttonClass(kind)} ${className}`}>
      {busy && <Loader2 size={18} className="animate-spin" aria-hidden />}{children}
    </button>
  );
}

export function LoginForm() {
  const [state, action, busy] = useActionState(login, null);
  const [visible, setVisible] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className={labelClass}>Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required className={`${inputClass} h-12`} />
      </div>
      <div>
        <label htmlFor="password" className={labelClass}>Password</label>
        <div className="relative">
          <input id="password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required className={`${inputClass} h-12 pr-12`} />
          <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-[10px] text-mute transition-colors hover:text-ink">
            {visible ? <EyeOff size={18} strokeWidth={1.75} aria-hidden /> : <Eye size={18} strokeWidth={1.75} aria-hidden />}
          </button>
        </div>
      </div>
      <Notice state={state} />
      <Submit busy={busy} className="h-12 w-full">Sign in</Submit>
    </form>
  );
}

/** Shrinks a phone photo to a 900 px square on white before it is sent. */
async function shrink(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const side = 900;
  const scale = Math.min(side / bitmap.width, side / bitmap.height, 1);
  const [w, h] = [Math.round(bitmap.width * scale), Math.round(bitmap.height * scale)];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, side, side);
  g.drawImage(bitmap, (side - w) / 2, (side - h) / 2, w, h);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.86));
  if (!blob) throw new Error("Could not read the photo");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

export function ProductForm({ product }: { product?: { id: string; name: string; sku: string; size: string | null; image: string | null } }) {
  const [state, action, busy] = useActionState(product ? updateProduct.bind(null, product.id) : createProduct, null);
  const [preview, setPreview] = useState<string | null>(product?.image ?? null);
  const [photoError, setPhotoError] = useState("");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [skuTouched, setSkuTouched] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const small = await shrink(file);
      const box = new DataTransfer();
      box.items.add(small);
      input.current!.files = box.files;
      setPreview(URL.createObjectURL(small));
      setPhotoError("");
    } catch {
      input.current!.value = "";
      setPhotoError("That photo could not be opened. Try a JPG or PNG.");
    }
  }

  return (
    <form action={action} className="space-y-5">
      <div className="flex items-center gap-4">
        <label className="grid size-28 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-black/20 bg-white text-mute transition-colors hover:bg-raised focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
          {preview
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={preview} alt="Product" className="size-full object-contain" />
            : <Camera size={24} strokeWidth={1.5} aria-hidden />}
          <input ref={input} type="file" name="photo" accept="image/*" onChange={pick} className="sr-only" aria-label="Product photo" />
        </label>
        <div className="text-[14px] text-soft">
          <p className="text-[15px] font-medium text-ink">Photo</p>
          <p className="mt-1">Customers see it after they scan. A plain white background looks best.</p>
          {photoError && <p className="mt-1 text-bad-ink">{photoError}</p>}
        </div>
      </div>
      <div>
        <label htmlFor="name" className={labelClass}>Product name</label>
        <input id="name" name="name" required maxLength={80} defaultValue={product?.name} className={inputClass}
          onChange={(e) => { if (!product && !skuTouched) setSku(e.target.value.split(/\s+/).map((w) => w[0] ?? "").join("").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4)); }} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="size" className={labelClass}>Size</label>
          <input id="size" name="size" maxLength={30} defaultValue={product?.size ?? ""} placeholder="300g" className={inputClass} />
        </div>
        <div>
          <label htmlFor="sku" className={labelClass}>Short code</label>
          <input id="sku" name="sku" maxLength={12} value={sku} disabled={!!product} aria-describedby="sku-hint"
            onChange={(e) => { setSku(e.target.value.toUpperCase()); setSkuTouched(true); }} className={`${inputClass} disabled:bg-raised disabled:text-soft`} />
        </div>
      </div>
      <p id="sku-hint" className="!mt-2 text-[14px] text-mute">Batches are named from the short code, for example {sku || "YP"}-2612-1.</p>
      <Notice state={state} />
      <Submit busy={busy} className="w-full sm:w-auto">{product ? "Save changes" : "Save product"}</Submit>
    </form>
  );
}

export function BatchForm({ productId }: { productId: string }) {
  const [state, action, busy] = useActionState(createBatch.bind(null, productId), null);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="quantity" className={labelClass}>How many labels</label>
          <input id="quantity" name="quantity" type="number" inputMode="numeric" min={1} max={200000} required placeholder="500" className={`num ${inputClass}`} />
        </div>
        <div>
          <label htmlFor="expires" className={labelClass}>Expiry date <span className="font-normal text-mute">optional</span></label>
          <input id="expires" name="expires" type="date" className={inputClass} />
        </div>
      </div>
      <Notice state={state} />
      <Submit busy={busy}>Make labels</Submit>
    </form>
  );
}

/** Makes labels in groups and shows how far it has got. Safe to stop and continue. */
export function MakeLabels({ batchId, made, total }: { batchId: string; made: number; total: number }) {
  const [count, setCount] = useState(made);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const started = useRef(false);
  const router = useRouter();

  async function run() {
    setRunning(true);
    setError("");
    let retries = 0;
    for (;;) {
      const r = await makeLabels(batchId).catch(() => ({ made: 0, total: 0, error: "Connection lost. Press continue." }));
      if (r.error === "retry" && retries++ < 5) continue;
      if (r.error) { setError(r.error); break; }
      setCount(r.made);
      if (r.made >= r.total) { router.refresh(); break; }
    }
    setRunning(false);
  }

  useEffect(() => {
    if (started.current || made >= total) return;
    started.current = true;
    void run();
    // Starts once, when the page opens on an unfinished batch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <div className="flex items-baseline justify-between text-[15px]">
        <span>{running ? "Making labels" : count >= total ? "All labels made" : "Not finished"}</span>
        <span className="num text-soft">{count.toLocaleString("en-US")} of {total.toLocaleString("en-US")}</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-raised" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count}>
        <div className="h-full origin-left rounded-full bg-gold transition-transform" style={{ transform: `scaleX(${count / total})` }} />
      </div>
      {error && <p role="alert" className="mt-3 text-[14px] text-bad-ink">{error}</p>}
      {!running && count < total && <button type="button" onClick={run} className={`${buttonClass("line")} mt-4`}>Continue</button>}
    </div>
  );
}

export function ActivateForm({ batchId, waiting }: { batchId: string; waiting: number }) {
  const [state, action, busy] = useActionState(activateLabels.bind(null, batchId), null);
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="activate" className={labelClass}>Labels stuck on products</label>
      <div className="flex gap-3">
        <input id="activate" name="quantity" type="number" inputMode="numeric" min={1} max={waiting} defaultValue={waiting || undefined} key={waiting}
          disabled={!waiting} required className={`num max-w-40 ${inputClass}`} />
        <Submit busy={busy || !waiting}>Activate</Submit>
      </div>
      <Notice state={state} />
    </form>
  );
}

const ASK = {
  cancel_unused: "Cancel every label that is not on a product? This cannot be undone.",
  recall: "Recall this whole batch? Customers who check these products will be told not to use them.",
  reset_demo: "Clear the checks on these demo labels so they can be used again?",
} as const;

/** Asks first, in the page itself, before anything that cannot be undone. */
export function BatchButton({ batchId, action, children }: { batchId: string; action: keyof typeof ASK; children: React.ReactNode }) {
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<FormState>(null);
  const [busy, start] = useTransition();
  if (asking) {
    return (
      <div className="w-full rounded-xl bg-raised p-4">
        <p className="text-[15px]">{ASK[action]}</p>
        <div className="mt-3 flex gap-3">
          <button type="button" disabled={busy} className={buttonClass("ink")}
            onClick={() => start(async () => { setState(await batchAction(batchId, action)); setAsking(false); })}>
            {busy && <Loader2 size={18} className="animate-spin" aria-hidden />} Yes, {String(children).toLowerCase()}
          </button>
          <button type="button" disabled={busy} className={buttonClass("line")} onClick={() => setAsking(false)}>Keep as is</button>
        </div>
      </div>
    );
  }
  return (
    <>
      <button type="button" className={buttonClass(action === "reset_demo" ? "line" : "danger")} onClick={() => { setState(null); setAsking(true); }}>{children}</button>
      {state && <div className="w-full"><Notice state={state} /></div>}
    </>
  );
}

export function PasswordForm() {
  const [state, action, busy] = useActionState(changePassword, null);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="current" className={labelClass}>Current password</label>
        <input id="current" name="current" type="password" autoComplete="current-password" required className={inputClass} />
      </div>
      <div>
        <label htmlFor="next" className={labelClass}>New password</label>
        <input id="next" name="next" type="password" autoComplete="new-password" minLength={10} required className={inputClass} />
      </div>
      <Notice state={state} />
      <Submit busy={busy}>Change password</Submit>
    </form>
  );
}

export function TestSmsForm() {
  const [state, action, busy] = useActionState(sendTestSms, null);
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="test-phone" className={labelClass}>Send a test message</label>
      <div className="flex gap-3">
        <input id="test-phone" name="phone" type="tel" inputMode="tel" placeholder="0712 345 678" required className={`num ${inputClass}`} />
        <Submit busy={busy} kind="line">Send</Submit>
      </div>
      <Notice state={state} />
    </form>
  );
}
