import { useEffect, useId, useRef, useState } from "react";
import { CircleHelp } from "lucide-react";
import { isAdministrator } from "../../api/auth";
import { useOrganizationSettings, useSaveOrganizationSettings } from "../../api/organization";
import Button from "../ui/Button";
import StateMessage from "../ui/StateMessage";
import SaveFeedback from "../ui/SaveFeedback";
import "./OrganizationSettings.css";
import { CURRENCY_OPTIONS, timeZoneOptions, withCurrentCountry, withCurrentOption } from "../../data/regionalOptions";

const POLICY_FIELDS = [
  ["minimumRestHours", "Minimum rest between shifts (hours)", 0, 168, 0.25, 8],
  ["maximumShiftHours", "Maximum shift length (hours)", 0.25, 168, 0.25, 16],
  ["breakRequiredAfterHours", "Break required after (hours)", 0, 168, 0.25, 6],
  ["minimumBreakMinutes", "Minimum break (minutes)", 0, 1440, 1, 30],
  ["hourlyRate", "Default hourly rate", 0, 100000000, 0.01, 1450],
  ["overtimeMultiplier", "Overtime multiplier", 1, 100, 0.01, 1.5],
];
const policyDefaults = Object.fromEntries(POLICY_FIELDS.map(([key, , , , , value]) => [key, value]));

const fieldHelp = {
  countryCode: "Saving this country also updates the country used to import public holidays.",
  regionCode: "Enter a subdivision code to include regional holidays, such as JM-01 for Kingston. Leave it blank for nationwide holidays only.",
  timeZone: "Choose the local time zone where your team works, even if you’re setting up the schedule from somewhere else.",
  workWeekStartDay: "Weekly schedules, reports and hour limits start on this day. Choosing Monday sets the end to Sunday.",
  workWeekEndDay: "The work week always lasts seven days. Choosing Saturday as the last day moves the start to Sunday.",
  minimumRestHours: "Time required between one shift ending and the next starting. With 8 hours of rest, someone finishing at 10 PM can start at 6 AM. Enter 0 to disable this rule.",
  maximumShiftHours: "The longest allowed shift, measured from start to finish, including breaks.",
  breakRequiredAfterHours: "A break is required only when a shift exceeds this length. With 6 hours selected, a 6-hour shift needs no break. Enter 0 to disable this rule.",
  minimumBreakMinutes: "For shifts that require a break, enter the shortest allowed break in minutes.",
  hourlyRate: "Payroll uses this amount per hour in the selected currency whenever an employee has no individual rate.",
  overtimeMultiplier: "Multiply the employee’s hourly rate by this number for overtime hours. For example, 1.5 means time and a half. This setting does not change when overtime begins.",
};

function SettingField({ field, label, children }) {
  const id = useId();
  const help = fieldHelp[field];
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = event => {
      if (event.key === "Escape" || (event.type === "pointerdown" && !trigger.current?.contains(event.target))) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [open]);

  return <div className="organization-field">
    <div className="organization-caption">
      <label htmlFor={id}>{label}</label>
      {help && <span ref={trigger} className="organization-help"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => { if (!trigger.current?.contains(document.activeElement)) setOpen(false); }}>
        <button type="button" aria-label={`Help for ${label}`} aria-describedby={`${id}-help`}
          onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
          onClick={() => setOpen(true)}>
          <CircleHelp size={16} aria-hidden="true" />
        </button>
        <span id={`${id}-help`} role="tooltip" hidden={!open}>{help}</span>
      </span>}
    </div>
    {children(id)}
  </div>;
}

const WEEK_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const CURRENCIES = { JM:"JMD", US:"USD", CA:"CAD", GB:"GBP", TT:"TTD", BB:"BBD", BS:"BSD", KY:"KYD", AU:"AUD", NZ:"NZD", IN:"INR", JP:"JPY", CN:"CNY", DE:"EUR", FR:"EUR", ES:"EUR", IT:"EUR", NL:"EUR" };
const ZONE_COUNTRIES = { "America/Jamaica":"JM", "America/New_York":"US", "America/Toronto":"CA", "Europe/London":"GB", "Asia/Kolkata":"IN", "Asia/Tokyo":"JP", "Australia/Sydney":"AU" };
const localeCountry = () => {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale || navigator.language || "";
  return locale.match(/[-_]([A-Z]{2})\b/i)?.[1]?.toUpperCase();
};
const locate = () => new Promise(resolve => {
  if (!navigator.geolocation) return resolve({ latitude:null, longitude:null });
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ latitude:coords.latitude, longitude:coords.longitude }),
    () => resolve({ latitude:null, longitude:null }),
    { enableHighAccuracy:false, timeout:8000, maximumAge:3600000 });
});
const detectedSettings = async () => {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Jamaica";
  const countryCode = ZONE_COUNTRIES[timeZone] || localeCountry() || "JM";
  const coordinates = await locate();
  return { locationName:coordinates.latitude == null ? countryCode : `${coordinates.latitude.toFixed(4)}, ${coordinates.longitude.toFixed(4)}`,
    countryCode, regionCode:null, timeZone, workWeekStartDay:1, currency:CURRENCIES[countryCode] || "USD", ...coordinates };
};

export default function OrganizationSettings() {
  const administrator = isAdministrator();
  const settings = useOrganizationSettings();
  const save = useSaveOrganizationSettings();
  const [form, setForm] = useState(null);
  const detectionStarted = useRef(false);

  useEffect(() => { if (settings.data) setForm({ ...policyDefaults, ...settings.data, regionCode:settings.data.regionCode ?? "", workWeekStartDay:settings.data.workWeekStartDay ?? 1 }); }, [settings.data]);
  useEffect(() => {
    if (!administrator || !settings.data || settings.data.isConfigured || detectionStarted.current) return;
    detectionStarted.current = true;
    detectedSettings().then(value => { const detected = { ...settings.data, ...value }; setForm(detected); save.mutate(detected); });
  }, [administrator, settings.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = field => event => { save.reset(); setForm(value => ({ ...value, [field]:event.target.value })); };
  const submit = event => { event.preventDefault(); save.mutate({ ...form, countryCode:form.countryCode.toUpperCase(), currency:form.currency.toUpperCase(), regionCode:form.regionCode || null }); };

  if (settings.isPending || !form) return <section className="card organization-settings"><p>Loading organization settings…</p></section>;
  if (settings.isError) return <StateMessage tone="error" title="Could not load organization settings" detail={settings.error?.message} />;
  return <section className="organization-settings" aria-labelledby="organization-settings-heading">
    <div><h2 id="organization-settings-heading">Organization defaults</h2><p>Location, timezone, work week, scheduling rules and payroll defaults.</p></div>
    {!form.isConfigured && administrator ? <p className="organization-detection">Detecting your location and regional defaults… Your browser may request location permission.</p> : null}
    {!administrator ? <p className="organization-readonly">Only administrators can change these organization-wide settings.</p> : null}
    <form className="card organization-form" onSubmit={submit}>
      <SettingField field="locationName" label="Location">{id => <input id={id} required maxLength="120" disabled={!administrator || save.isPending} value={form.locationName} onChange={change("locationName")} placeholder="Kingston office" />}</SettingField>
      <SettingField field="countryCode" label="Country">{id => <select id={id} required disabled={!administrator || save.isPending} value={form.countryCode} onChange={change("countryCode")}>{withCurrentCountry(form.countryCode).map(({ code, name }) => <option key={code} value={code}>{name} ({code})</option>)}</select>}</SettingField>
      <SettingField field="regionCode" label="Region code">{id => <input id={id} maxLength="20" disabled={!administrator || save.isPending} value={form.regionCode} onChange={change("regionCode")} placeholder="Optional" />}</SettingField>
      <SettingField field="timeZone" label="Timezone">{id => <select id={id} required disabled={!administrator || save.isPending} value={form.timeZone} onChange={change("timeZone")}>{withCurrentOption(timeZoneOptions(), form.timeZone).map(zone => <option key={zone}>{zone}</option>)}</select>}</SettingField>
      <SettingField field="currency" label="Currency">{id => <select id={id} required disabled={!administrator || save.isPending} value={form.currency} onChange={change("currency")}>{withCurrentOption(CURRENCY_OPTIONS, form.currency).map(currency => <option key={currency}>{currency}</option>)}</select>}</SettingField>
      <SettingField field="workWeekStartDay" label="Work week starts">{id => <select id={id} disabled={!administrator || save.isPending} value={form.workWeekStartDay ?? 1} onChange={event => { save.reset(); setForm(value => ({ ...value, workWeekStartDay:Number(event.target.value) })); }}>{WEEK_DAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}</select>}</SettingField>
      <SettingField field="workWeekEndDay" label="Work week ends">{id => <select id={id} disabled={!administrator || save.isPending} value={((form.workWeekStartDay ?? 1) + 6) % 7} onChange={event => { save.reset(); setForm(value => ({ ...value, workWeekStartDay:(Number(event.target.value) + 1) % 7 })); }}>{WEEK_DAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}</select>}</SettingField>
      {POLICY_FIELDS.map(([key, label, min, max, step]) => <SettingField key={key} field={key} label={label}>{id => <input id={id}
        type="number" required min={min} max={max} step={step}
        disabled={!administrator || save.isPending} value={form[key] ?? ""}
        onChange={event => { save.reset(); setForm(value => ({ ...value, [key]:event.target.value === "" ? "" : Number(event.target.value) })); }}
      />}</SettingField>)}
      <p>The default hourly rate applies when an employee has no individual rate. Payroll amounts use the selected currency.</p>
      <p>The work week is seven consecutive days. Changing either day updates the other and changes weekly scheduling, reports and hour limits.</p>
      {form.latitude != null ? <small>Detected coordinates: {Number(form.latitude).toFixed(4)}, {Number(form.longitude).toFixed(4)}</small> : null}
      {administrator ? <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save organization defaults"}</Button> : null}
    </form>
    <SaveFeedback mutation={save} success="Organization defaults saved." />
  </section>;
}
