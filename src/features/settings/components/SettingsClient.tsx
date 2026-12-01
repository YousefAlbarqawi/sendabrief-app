"use client";

import { useState, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { changePassword } from "@/app/actions/change-password";
import { deleteAccount } from "@/app/actions/delete-account";
import { saveBranding } from "@/app/actions/save-branding";
import { updateWorkspace } from "@/app/actions/update-workspace";
import type { PlanTier } from "@/types/supabase";
import styles from "./Settings.module.css";
import { updateProfileName } from "@/app/actions/update-profile-name";

// ── Brand color presets ────────────────────────────────────────────────────
const COLOR_PRESETS = [
  { hex: "#1a2744", label: "Navy" },
  { hex: "#0f4c81", label: "Royal Blue" },
  { hex: "#1d4ed8", label: "Blue" },
  { hex: "#059669", label: "Emerald" },
  { hex: "#7c3aed", label: "Violet" },
  { hex: "#dc2626", label: "Red" },
  { hex: "#d97706", label: "Amber" },
  { hex: "#374151", label: "Slate" },
] as const;

// ── Types ─────────────────────────────────────────────────────────────────

interface SettingsClientProps {
  userEmail: string;
  /** Null for accounts created before the signup name field. */
  userName: string | null;
  isOwner: boolean;
  plan: PlanTier;
  workspaceName: string;
  brandLogoUrl: string | null;
  brandColor: string | null;
  brandName: string | null;
}

type ButtonState = "idle" | "saving" | "saved" | "error";

// ── Helpers ───────────────────────────────────────────────────────────────

function passwordStrength(pw: string): 0 | 1 | 2 | 3 | 4 {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8)  score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
}

const STRENGTH_LABELS = ["", "Weak", "Fair", "Good", "Strong"] as const;
const STRENGTH_CLASSES = ["", styles.strengthWeak, styles.strengthFair, styles.strengthGood, styles.strengthStrong] as const;

// ── Component ─────────────────────────────────────────────────────────────

export function SettingsClient({
  userEmail,
  userName: initialUserName,
  isOwner,
  plan,
  workspaceName: initialWorkspaceName,
  brandLogoUrl: initialBrandLogoUrl,
  brandColor: initialBrandColor,
  brandName: initialBrandName,
}: SettingsClientProps): JSX.Element {
  const router = useRouter();

  // ── Profile state ─────────────────────────────────────────────────────
  const [fullName, setFullName] = useState(initialUserName ?? "");
  const [savedFullName, setSavedFullName] = useState(initialUserName ?? "");
  const [nameState, setNameState] = useState<ButtonState>("idle");
  const [nameError, setNameError] = useState("");
  const nameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Workspace state ───────────────────────────────────────────────────
  const [workspaceName, setWorkspaceName] = useState(initialWorkspaceName);
  const [savedWorkspaceName, setSavedWorkspaceName] = useState(initialWorkspaceName);
  const [workspaceState, setWorkspaceState] = useState<ButtonState>("idle");
  const [workspaceError, setWorkspaceError] = useState("");
  const workspaceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Branding state ────────────────────────────────────────────────────
  const [brandLogoUrl, setBrandLogoUrl]   = useState<string | null>(initialBrandLogoUrl);
  const [brandName, setBrandName]         = useState(initialBrandName ?? "");
  const [brandColor, setBrandColor]       = useState(initialBrandColor ?? "");
  const [logoFile, setLogoFile]           = useState<File | null>(null);
  const [logoPreview, setLogoPreview]     = useState<string | null>(null);
  const [removeLogo, setRemoveLogo]       = useState(false);
  const [brandState, setBrandState]       = useState<ButtonState>("idle");
  const [brandError, setBrandError]       = useState("");
  const [isDragging, setIsDragging]       = useState(false);
  const brandTimer  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // ── Password state ────────────────────────────────────────────────────
  const [pwNew, setPwNew]         = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwShowNew, setPwShowNew] = useState(false);
  const [pwShowConfirm, setPwShowConfirm] = useState(false);
  const [pwState, setPwState]     = useState<ButtonState>("idle");
  const [pwInlineError, setPwInlineError] = useState("");

  // ── Danger zone state ─────────────────────────────────────────────────
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState("");
  const [deleteState, setDeleteState] = useState<ButtonState>("idle");
  const [deleteInlineError, setDeleteInlineError] = useState("");

  // ── Timers ────────────────────────────────────────────────────────────
  const pwTimer    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const delTimer   = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Derived values ────────────────────────────────────────────────────
  const pwStrength = useMemo(() => passwordStrength(pwNew), [pwNew]);
  const pwsMatch   = pwConfirm.length > 0 && pwNew === pwConfirm;
  const pwsMismatch = pwConfirm.length > 0 && pwNew !== pwConfirm;

  // Unsaved branding changes: name/colour differ from server values, or there's a pending file op.
  const hasUnsavedBranding = useMemo((): boolean => {
    if (logoFile || removeLogo) return true;
    if (brandName !== (initialBrandName ?? "")) return true;
    const normColor = brandColor.trim().toLowerCase();
    const normInit  = (initialBrandColor ?? "").trim().toLowerCase();
    if (normColor !== normInit) return true;
    return false;
  }, [logoFile, removeLogo, brandName, initialBrandName, brandColor, initialBrandColor]);

  // Normalise brandColor to a valid 6-digit hex for <input type="color">.
  // Falls back to brand primary so the picker always has a sensible starting value.
  const colorInputValue = useMemo((): string => {
    if (/^#[0-9a-fA-F]{6}$/.test(brandColor)) return brandColor;
    if (/^#[0-9a-fA-F]{3}$/.test(brandColor)) {
      const r = brandColor[1]; const g = brandColor[2]; const b = brandColor[3];
      return `#${r}${r}${g}${g}${b}${b}`;
    }
    return "#1a2744";
  }, [brandColor]);

  // ── Handlers ──────────────────────────────────────────────────────────

  const flashButton = useCallback(
    (
      setter: (s: ButtonState) => void,
      timer: React.MutableRefObject<ReturnType<typeof setTimeout> | null>,
      result: "saved" | "error"
    ) => {
      setter(result);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setter("idle"), 2200);
    },
    []
  );

  const handleSaveName = useCallback(async () => {
    setNameError("");
    const trimmed = fullName.trim();
    if (!trimmed) { setNameError("Name is required."); return; }
    if (nameState === "saving") return;

    setNameState("saving");
    const result = await updateProfileName(trimmed);
    if (result.error) {
      setNameError(result.error);
      flashButton(setNameState, nameTimer, "error");
    } else {
      setFullName(result.name ?? trimmed);
      setSavedFullName(result.name ?? trimmed);
      flashButton(setNameState, nameTimer, "saved");
      // The header and team pages render this name server-side; refresh so it
      // updates without a manual reload.
      router.refresh();
    }
  }, [fullName, nameState, flashButton, router]);

  const handleSaveWorkspace = useCallback(async () => {
    setWorkspaceError("");
    const trimmed = workspaceName.trim();
    if (!trimmed) { setWorkspaceError("Workspace name is required."); return; }
    if (workspaceState === "saving") return;

    setWorkspaceState("saving");
    const result = await updateWorkspace({ name: trimmed });
    if (result.error) {
      setWorkspaceError(result.error);
      flashButton(setWorkspaceState, workspaceTimer, "error");
    } else {
      setWorkspaceName(result.name ?? trimmed);
      setSavedWorkspaceName(result.name ?? trimmed);
      flashButton(setWorkspaceState, workspaceTimer, "saved");
    }
  }, [workspaceName, workspaceState, flashButton]);

  const handleChangePassword = useCallback(async () => {
    setPwInlineError("");
    if (pwNew.length < 8) { setPwInlineError("Password must be at least 8 characters."); return; }
    if (pwNew !== pwConfirm) { setPwInlineError("Passwords do not match."); return; }
    if (pwState === "saving") return;

    setPwState("saving");
    const result = await changePassword(pwNew, pwConfirm);
    if (result.error) {
      setPwInlineError(result.error);
      flashButton(setPwState, pwTimer, "error");
    } else {
      flashButton(setPwState, pwTimer, "saved");
      setPwNew("");
      setPwConfirm("");
      setPwInlineError("");
    }
  }, [pwNew, pwConfirm, pwState, flashButton]);

  const handlePwKeyDown = useCallback(
    (e: React.KeyboardEvent) => { if (e.key === "Enter") handleChangePassword(); },
    [handleChangePassword]
  );

  const handleDeleteAccount = useCallback(async () => {
    setDeleteInlineError("");
    if (deleteConfirmEmail !== userEmail) {
      setDeleteInlineError("Email does not match.");
      return;
    }
    if (deleteState === "saving") return;
    setDeleteState("saving");
    const result = await deleteAccount();
    if (result.error) {
      setDeleteInlineError(result.error);
      flashButton(setDeleteState, delTimer, "error");
    } else {
      router.push("/login");
    }
  }, [deleteConfirmEmail, userEmail, deleteState, flashButton, router]);

  const handleColorPickerChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    // Native color picker always emits valid #rrggbb - set directly.
    setBrandColor(e.target.value);
    setBrandError("");
  }, []);

  const handleColorTextChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setBrandColor(e.target.value);
    setBrandError("");
  }, []);

  const handleRemoveLogo = useCallback(() => {
    setLogoFile(null);
    setLogoPreview(null);
    setRemoveLogo(true);
    setBrandLogoUrl(null);
    if (logoInputRef.current) logoInputRef.current.value = "";
  }, []);

  const processLogoFile = useCallback((file: File) => {
    if (file.size > 1_048_576) {
      setBrandError("Logo must be under 1 MB.");
      return;
    }
    const allowed = ["image/png", "image/svg+xml", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      setBrandError("Please upload a PNG, SVG, JPG, or WebP file.");
      return;
    }
    setBrandError("");
    setLogoFile(file);
    setRemoveLogo(false);
    setLogoPreview(URL.createObjectURL(file));
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processLogoFile(file);
  }, [processLogoFile]);

  const handleLogoChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    processLogoFile(file);
  }, [processLogoFile]);

  const handleSaveBranding = useCallback(async () => {
    setBrandError("");
    if (brandState === "saving") return;
    setBrandState("saving");

    // File cannot be passed as a plain argument to a Server Action -
    // build a FormData payload so Next.js serialises it correctly.
    const fd = new FormData();
    fd.append("brandName",  brandName);
    fd.append("brandColor", brandColor);
    if (removeLogo)        fd.append("removeLogo", "true");
    if (logoFile)          fd.append("logoFile", logoFile);

    const result = await saveBranding(fd);
    if ("error" in result) {
      setBrandError(result.error);
      flashButton(setBrandState, brandTimer, "error");
    } else {
      setBrandLogoUrl(result.brandLogoUrl);
      setBrandColor(result.brandColor ?? "");
      setBrandName(result.brandName ?? "");
      setLogoFile(null);
      setLogoPreview(null);
      setRemoveLogo(false);
      flashButton(setBrandState, brandTimer, "saved");
    }
  }, [brandName, brandColor, logoFile, removeLogo, brandState, flashButton]);

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className={styles.page}>

      {/* ── Account section ── */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Account</h2>
          <p className={styles.sectionDesc}>Your login credentials.</p>
        </div>

        <div className={styles.card}>

          {/* Your name. Above the address on purpose: it is the editable one,
              and it is what colleagues actually see. */}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="profile-name">Your name</label>
            <div className={styles.inputWrapper}>
              <input
                id="profile-name"
                className={styles.input}
                type="text"
                value={fullName}
                onChange={(e) => { setFullName(e.target.value); setNameError(""); }}
                placeholder="Jamie Smith"
                maxLength={80}
                autoComplete="name"
              />
            </div>
            {nameError && <p className={styles.fieldError}>{nameError}</p>}
            <p className={styles.hint}>This is how teammates see you across Sendabrief.</p>
            <div className={styles.actions}>
              {fullName.trim() !== savedFullName && nameState === "idle" && (
                <span className={styles.unsavedBadge}>Unsaved changes</span>
              )}
              <SaveButton
                state={nameState}
                disabled={nameState === "saving" || !fullName.trim() || fullName.trim() === savedFullName}
                idleLabel="Save name"
                onClick={handleSaveName}
              />
            </div>
          </div>

          <div className={styles.divider} />

          {/* Email */}
          <div className={styles.field}>
            <label className={styles.label}>Email address</label>
            <div className={styles.inputWrapper}>
              <input
                className={styles.input}
                type="email"
                value={userEmail}
                readOnly
                aria-readonly="true"
              />
            </div>
            <p className={styles.hint}>To change your email, contact support.</p>
          </div>

          <div className={styles.divider} />

          {/* Change password */}
          <div className={styles.fieldGroup}>
            <h3 className={styles.groupTitle}>Change password</h3>

            {/* New password */}
            <div className={styles.field}>
              <label className={styles.label} htmlFor="pw-new">New password</label>
              <div className={styles.inputWrapper}>
                <input
                  id="pw-new"
                  className={styles.input}
                  type={pwShowNew ? "text" : "password"}
                  value={pwNew}
                  onChange={(e) => { setPwNew(e.target.value); setPwInlineError(""); }}
                  onKeyDown={handlePwKeyDown}
                  placeholder="Min. 8 characters"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className={styles.eyeBtn}
                  onClick={() => setPwShowNew((v) => !v)}
                  aria-label={pwShowNew ? "Hide password" : "Show password"}
                >
                  {pwShowNew ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>

              {/* Strength meter */}
              {pwNew.length > 0 && (
                <div className={styles.strengthRow}>
                  <div className={styles.strengthBar}>
                    {[1, 2, 3, 4].map((seg) => (
                      <div
                        key={seg}
                        className={`${styles.strengthSeg} ${pwStrength >= seg ? STRENGTH_CLASSES[pwStrength] : ""}`}
                      />
                    ))}
                  </div>
                  <span className={`${styles.strengthLabel} ${STRENGTH_CLASSES[pwStrength]}`}>
                    {STRENGTH_LABELS[pwStrength]}
                  </span>
                </div>
              )}
            </div>

            {/* Confirm password */}
            <div className={styles.field}>
              <label className={styles.label} htmlFor="pw-confirm">Confirm new password</label>
              <div className={styles.inputWrapper}>
                <input
                  id="pw-confirm"
                  className={`${styles.input} ${pwsMismatch ? styles.inputError : ""} ${pwsMatch ? styles.inputValid : ""}`}
                  type={pwShowConfirm ? "text" : "password"}
                  value={pwConfirm}
                  onChange={(e) => { setPwConfirm(e.target.value); setPwInlineError(""); }}
                  onKeyDown={handlePwKeyDown}
                  placeholder="Repeat new password"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className={styles.eyeBtn}
                  onClick={() => setPwShowConfirm((v) => !v)}
                  aria-label={pwShowConfirm ? "Hide password" : "Show password"}
                >
                  {pwShowConfirm ? <EyeOffIcon /> : <EyeIcon />}
                </button>
                {pwsMatch && (
                  <span className={styles.matchTick} aria-label="Passwords match">
                    <CheckIcon />
                  </span>
                )}
              </div>
              {pwsMismatch && <p className={styles.fieldError}>Passwords do not match.</p>}
            </div>

            {pwInlineError && !pwsMismatch && (
              <p className={styles.fieldError}>{pwInlineError}</p>
            )}

            <div className={styles.actions}>
              <SaveButton
                state={pwState}
                disabled={pwState === "saving" || !pwNew || !pwConfirm || pwsMismatch}
                idleLabel="Update password"
                onClick={handleChangePassword}
              />
            </div>
          </div>

        </div>
      </section>

      {/* ── Workspace section (owner/admin only) ── */}
      {isOwner && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Workspace</h2>
            <p className={styles.sectionDesc}>The name shown across your team and shared documents.</p>
          </div>

          <div className={styles.card}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="workspace-name">Workspace name</label>
              <div className={styles.inputWrapper}>
                <input
                  id="workspace-name"
                  className={styles.input}
                  type="text"
                  value={workspaceName}
                  onChange={(e) => { setWorkspaceName(e.target.value); setWorkspaceError(""); }}
                  placeholder="Acme Corp"
                  maxLength={80}
                  autoComplete="organization"
                />
              </div>
              {workspaceError && <p className={styles.fieldError}>{workspaceError}</p>}
            </div>

            <div className={styles.actions}>
              {workspaceName.trim() !== savedWorkspaceName && workspaceState === "idle" && (
                <span className={styles.unsavedBadge}>Unsaved changes</span>
              )}
              <SaveButton
                state={workspaceState}
                disabled={workspaceState === "saving" || !workspaceName.trim() || workspaceName.trim() === savedWorkspaceName}
                idleLabel="Save workspace name"
                onClick={handleSaveWorkspace}
              />
            </div>
          </div>
        </section>
      )}

      {/* ── Branding section (Pro only, owner/admin only) ── */}
      {isOwner && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Branding</h2>
          <p className={styles.sectionDesc}>
            White-label your client portal with your own logo and brand colour.
          </p>
        </div>

        {plan !== "pro" ? (
          <div className={styles.card}>
            <div className={styles.upgradeBlock}>
              <span className={styles.upgradeLock} aria-hidden="true">
                <LockIcon />
              </span>
              <div>
                <p className={styles.upgradeTitle}>Sendabrief Pro required</p>
                <p className={styles.upgradeBody}>
                  White-label branding is available on the Sendabrief Pro plan. Upgrade to replace
                  the Sendabrief branding with your own logo on your client portal.
                </p>
              </div>
              <a href="/dashboard/settings/billing" className={styles.upgradeBtn}>
                Upgrade to Pro
              </a>
            </div>
          </div>
        ) : (
          <div className={styles.card}>

            {/* Brand / company name */}
            <div className={styles.field}>
              <div className={styles.labelRow}>
                <label className={styles.label} htmlFor="brand-name">Brand / company name</label>
                <span className={`${styles.charCount} ${brandName.length > 72 ? styles.charCountWarn : ""}`}>
                  {brandName.length}/80
                </span>
              </div>
              <div className={styles.inputWrapper}>
                <input
                  id="brand-name"
                  className={styles.input}
                  type="text"
                  value={brandName}
                  onChange={(e) => { setBrandName(e.target.value); setBrandError(""); }}
                  placeholder="Acme Corp"
                  maxLength={80}
                  autoComplete="organization"
                />
              </div>
              <p className={styles.hint}>
                Shown in your client portal instead of your organization name. Leave blank to omit.
              </p>
            </div>

            <div className={styles.divider} />

            {/* Logo upload */}
            <div className={styles.field}>
              <label className={styles.label}>Brand logo</label>
              <p className={styles.hint}>PNG, SVG, JPG or WebP. Max 1 MB. Shown on your client portal.</p>

              {/* Drag-and-drop zone */}
              <div
                className={`${styles.dropZone} ${isDragging ? styles.dropZoneActive : ""} ${(logoPreview || (brandLogoUrl && !removeLogo)) ? styles.dropZoneHasLogo : ""}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => logoInputRef.current?.click()}
                role="button"
                tabIndex={0}
                aria-label="Upload brand logo - drag and drop or click to browse"
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") logoInputRef.current?.click(); }}
              >
                {(logoPreview || brandLogoUrl) && !removeLogo ? (
                  <div className={styles.dropZonePreview}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={logoPreview ?? brandLogoUrl!}
                      alt="Brand logo preview"
                      className={styles.logoPreview}
                    />
                    <span className={styles.dropZoneReplaceHint}>Click or drag to replace</span>
                  </div>
                ) : (
                  <div className={styles.dropZoneEmpty}>
                    <UploadIcon />
                    <span className={styles.dropZoneLabel}>
                      {isDragging ? "Drop to upload" : "Drag & drop or click to upload"}
                    </span>
                  </div>
                )}
              </div>

              {(logoPreview || (brandLogoUrl && !removeLogo)) && (
                <button
                  type="button"
                  className={styles.logoRemoveBtn}
                  onClick={(e) => { e.stopPropagation(); handleRemoveLogo(); }}
                  aria-label="Remove logo"
                >
                  <XIcon />
                  Remove logo
                </button>
              )}

              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/svg+xml,image/jpeg,image/webp"
                onChange={handleLogoChange}
                style={{ display: "none" }}
                aria-hidden="true"
              />
            </div>

            <div className={styles.divider} />

            {/* Colour picker */}
            <div className={styles.field}>
              <label className={styles.label} htmlFor="brand-color-text">Brand colour</label>
              <p className={styles.hint}>
                Used to tint your client portal name and accents.
              </p>
              <div className={styles.colorRow}>
                {/* Native browser color picker - opens a full hue/saturation/lightness UI */}
                <label className={styles.colorPickerLabel} aria-label="Open colour picker">
                  <input
                    type="color"
                    className={styles.colorPickerInput}
                    value={colorInputValue}
                    onChange={handleColorPickerChange}
                    tabIndex={0}
                    title="Pick a colour"
                  />
                </label>

                {/* Hex text input - stays in sync with the picker */}
                <div className={styles.inputWrapper}>
                  <input
                    id="brand-color-text"
                    className={styles.input}
                    type="text"
                    value={brandColor}
                    onChange={handleColorTextChange}
                    placeholder="#1a2744"
                    maxLength={7}
                    spellCheck={false}
                    autoComplete="off"
                  />
                </div>
              </div>

              {/* Color presets */}
              <div className={styles.colorPresets} role="group" aria-label="Color presets">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    className={`${styles.colorPreset} ${brandColor.toLowerCase() === preset.hex ? styles.colorPresetActive : ""}`}
                    style={{ background: preset.hex }}
                    title={preset.label}
                    aria-label={`Set brand colour to ${preset.label} (${preset.hex})`}
                    onClick={() => { setBrandColor(preset.hex); setBrandError(""); }}
                  />
                ))}
              </div>
            </div>

            {/* Live footer preview */}
            <BrandingFooterPreview
              brandLogoUrl={removeLogo ? null : (logoPreview ?? brandLogoUrl)}
              brandColor={/^#[0-9a-fA-F]{3,6}$/.test(brandColor) ? brandColor : null}
              brandName={brandName.trim() || null}
            />

            {brandError && <p className={styles.fieldError}>{brandError}</p>}

            <div className={styles.actions}>
              {hasUnsavedBranding && brandState === "idle" && (
                <span className={styles.unsavedBadge}>Unsaved changes</span>
              )}
              <SaveButton
                state={brandState}
                disabled={brandState === "saving"}
                idleLabel="Save branding"
                onClick={handleSaveBranding}
              />
            </div>
          </div>
        )}
      </section>
      )}

      {/* ── Danger zone ── */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={`${styles.sectionTitle} ${styles.dangerTitle}`}>Danger zone</h2>
          <p className={styles.sectionDesc}>Irreversible actions. Proceed carefully.</p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>

        <div className={`${styles.card} ${styles.dangerCard}`}>
          <div className={styles.dangerInfo}>
            <p className={styles.dangerHeading}>Delete account</p>
            <p className={styles.dangerBody}>
              Permanently deletes your account and all associated data. This cannot be undone.
            </p>
          </div>

          <div className={styles.divider} />

          <div className={styles.field}>
            <label className={styles.label} htmlFor="delete-confirm">
              Type <strong>{userEmail}</strong> to confirm
            </label>
            <input
              id="delete-confirm"
              className={`${styles.input} ${styles.inputDanger}`}
              type="email"
              value={deleteConfirmEmail}
              onChange={(e) => { setDeleteConfirmEmail(e.target.value); setDeleteInlineError(""); }}
              placeholder={userEmail}
              autoComplete="off"
            />
            {deleteInlineError && <p className={styles.fieldError}>{deleteInlineError}</p>}
          </div>

          <div className={styles.actions}>
            <button
              className={styles.btnDanger}
              onClick={handleDeleteAccount}
              disabled={deleteState === "saving" || deleteConfirmEmail !== userEmail}
            >
              {deleteState === "saving" ? "Deleting…" : "Delete my account"}
            </button>
          </div>
        </div>

        </div>{/* end danger cards wrapper */}
      </section>

    </div>
  );
}

// ── BrandingFooterPreview ──────────────────────────────────────────────────

interface BrandingFooterPreviewProps {
  brandLogoUrl: string | null;
  brandColor: string | null;
  brandName: string | null;
}

function BrandingFooterPreview({ brandLogoUrl, brandColor, brandName }: BrandingFooterPreviewProps): JSX.Element {
  const accentColor = brandColor ?? "#1a2744";
  const hasContent = !!brandLogoUrl || !!brandName;

  return (
    <div className={styles.footerPreview}>
      <p className={styles.footerPreviewLabel}>Client portal preview</p>
      <div className={styles.footerPreviewBox} style={{ borderTopColor: accentColor }}>
        {hasContent ? (
          <div className={styles.footerPreviewContent}>
            {brandLogoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brandLogoUrl} alt="Logo" className={styles.footerPreviewLogo} />
            )}
            {brandName && (
              <span className={styles.footerPreviewName} style={{ color: accentColor }}>
                {brandName}
              </span>
            )}
          </div>
        ) : (
          <span className={styles.footerPreviewEmpty}>
            No branding set - default Sendabrief branding will be shown
          </span>
        )}
      </div>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────

interface SaveButtonProps {
  state: ButtonState;
  disabled: boolean;
  idleLabel: string;
  onClick: () => void;
}

function SaveButton({ state, disabled, idleLabel, onClick }: SaveButtonProps): JSX.Element {
  return (
    <button
      className={`${styles.btnPrimary} ${state === "saved" ? styles.btnSaved : ""} ${state === "error" ? styles.btnError : ""}`}
      onClick={onClick}
      disabled={disabled}
    >
      {state === "saving" && "Saving…"}
      {state === "saved"  && <><CheckIcon /> Saved</>}
      {state === "error"  && "Failed - try again"}
      {state === "idle"   && idleLabel}
    </button>
  );
}

// ── Icons (inline SVG, zero deps) ──────────────────────────────────────────

function EyeIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>
  );
}

function EyeOffIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
      <line x1="1" y1="1" x2="23" y2="23"/>
    </svg>
  );
}

function CheckIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polyline points="20 6 9 17 4 12"/>
    </svg>
  );
}

function LockIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
      <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
    </svg>
  );
}

function UploadIcon(): JSX.Element {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
      <polyline points="17 8 12 3 7 8"/>
      <line x1="12" y1="3" x2="12" y2="15"/>
    </svg>
  );
}

function XIcon(): JSX.Element {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <line x1="18" y1="6" x2="6" y2="18"/>
      <line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  );
}

