// Builds docs/i18n/es-review.md, the sheet a native speaker checks: every message a
// translation marks as needing native review (its `needsReview` list), with the English,
// the translation and where it shows. messages/i18n.test.ts keeps the file current.
import type { Messages } from '@solara/core/i18n'

/** Where each namespace's text shows, for the reviewer. */
const CONTEXT: Record<string, string> = {
  app: 'Who should ask a health professional: after the dashboard footer, the skin type step, the sunscreen guide, the vitamin D log and Settings, Sun profile',
  core: 'UV categories, rain and heat, forecast confidence (dashboard, alerts, calendar feed)',
  briefing: 'The daily briefing at the top of the dashboard, and shared briefings',
  sunscreen: 'Sunscreen coaching: the timer, activity cards, Settings; the reapply reminder push',
  server:
    'Pushes and the calendar feed: the Pro morning and UV alerts, the daily UV push, event heads-ups, feed events',
  skinQuiz: 'The Fitzpatrick skin type questionnaire (setup and Settings)',
  dashboard: 'The dashboard: burn time and vitamin D cards, calendar event text',
  rightNow:
    'The direct answer at the top of the dashboard (design preview, ROADMAP item 61): whether it is fine to go out, what protection to use and how long until a burn',
  settings: 'Settings',
  setup: 'Setup and the skin type step',
  activities: 'Activity cards, the hero slot and the activity editor',
  events: 'Imported events and their UV',
  site: 'The static pages (landing, legal and city pages, at /es/): the shared disclaimer',
  vitaminD:
    'The vitamin D log (dashboard, "Vitamin D log"): estimates, burn risk beside each session and how they work',
  travel:
    'The travel prompt above the dashboard, when the device is far from the place shown (ROADMAP item 54)',
  calendar: 'The Calendar view and the calendar feed card',
  cityPages: 'The city pages (/es/uv/ and /es/uv/<city>/): the facts about each city and the notes',
}

/**
 * Whole documents a native speaker (and counsel) reviews against the English, rather than
 * message by message: the legal pages are written whole in each language.
 */
const DOCUMENTS = [
  {
    page: '/es/privacy/',
    source: 'app/es/privacy/page.tsx',
    english: '/privacy/',
    note: 'The privacy policy, in full. It states that the English version prevails.',
  },
  {
    page: '/es/terms/',
    source: 'app/es/terms/page.tsx',
    english: '/terms/',
    note: 'The terms of use, in full, including the "not medical advice" section. It states that the English version prevails.',
  },
]

/**
 * Lines a legal page gained after its first whole translation, so a reviewer who has
 * already read the page checks just these. Each is the line as both pages write it.
 */
export const DOCUMENT_CHANGES = [
  {
    page: '/es/privacy/',
    version: 'November 1, 2026',
    section: 'Qué recopila Solara',
    english:
      "Language. The language you choose in Settings or, with Automatic, the one Solara works out from your device (English or Spanish, never your device's full list of languages), kept with your account so notifications, reminders and the calendar feed are written in it. With Automatic, the last device you open Solara on sets it.",
    spanish:
      'Idioma. El idioma que eliges en Configuración o, con Automático, el que Solara deduce de tu dispositivo (inglés o español, nunca la lista completa de idiomas de tu dispositivo), guardado con tu cuenta para escribir en él las notificaciones, los recordatorios y el calendario suscrito. Con Automático, lo fija el último dispositivo en que abres Solara.',
  },
  {
    page: '/es/privacy/',
    version: 'November 1, 2026',
    section: 'Cuánto tiempo se guarda la información',
    english:
      "A note that an account was deleted on the Account data controls page (its former account id and the time, linked to no sign-in), so another open tab cannot bring the account back: a day, once Solara's automatic clean-up is switched on, and until then it stays.",
    spanish:
      'Una nota de que una cuenta se eliminó en la página de controles de datos de la cuenta (su identificador anterior y la hora, sin vínculo con ningún inicio de sesión), para que otra pestaña abierta no pueda recuperar la cuenta: un día, cuando se active la limpieza automática de Solara, y hasta entonces se conserva.',
  },
  {
    page: '/es/terms/',
    version: 'November 1, 2026',
    section: 'No es consejo médico',
    english:
      "Solara's planning windows, burn times, sunscreen guidance, vitamin D figures and other estimates are for planning and tracking. They are not medical advice, a diagnosis or a treatment, and they do not replace a health professional.",
    spanish:
      'Los horarios para planificar, los tiempos hasta quemarte, la orientación sobre el protector solar, las cifras de vitamina D y las demás estimaciones de Solara sirven para planificar y llevar un registro. No son consejo médico, ni un diagnóstico ni un tratamiento, y no reemplazan a un profesional de la salud.',
  },
  {
    page: '/es/terms/',
    version: 'November 1, 2026',
    section: 'No es consejo médico',
    english:
      "If you have a medical condition, take a medicine that makes you more sensitive to the sun, are pregnant, or are worried about your skin or vitamin D, ask a health professional before relying on Solara's estimates.",
    spanish:
      'Si tienes un problema de salud, tomas un medicamento que te hace más sensible al sol, estás embarazada o te preocupa tu piel o tu vitamina D, consulta a un profesional de la salud antes de confiar en las estimaciones de Solara.',
  },
  {
    page: '/es/terms/',
    version: 'November 1, 2026',
    section: 'No es consejo médico',
    english:
      'Solara does not guarantee that following its estimates prevents sunburn, skin damage, heat illness or other harm, or that any time outdoors is safe.',
    spanish:
      'Solara no garantiza que seguir sus estimaciones evite quemaduras solares, daños en la piel, enfermedades por calor u otros daños, ni que algún momento al aire libre sea seguro.',
  },
  {
    page: '/es/terms/',
    version: 'November 1, 2026',
    section: 'Pronósticos y estimaciones',
    english:
      'Use current local conditions, follow public health guidance and use appropriate sun protection.',
    spanish:
      'Ten en cuenta las condiciones locales del momento, sigue las recomendaciones de salud pública y usa una protección solar adecuada.',
  },
]

/** A message with its parameters shown as {1}, {2}, ... (a list as one value). */
function show(message: Messages[string]): string {
  if (typeof message === 'string') return message
  const names = Array.from({ length: message.length }, (_, i) => `{${i + 1}}`)
  try {
    return message(...names)
  } catch {
    return message(...names.map(name => [name]))
  }
}

/**
 * The other forms of a message that reads differently without one of its values (a flag
 * such as "is the clear sky known", or a value that can be absent), so that the reviewer
 * sees each one. A form that prints the missing value is no form of its own.
 */
function otherForms(message: Messages[string], shown: string): string[] {
  if (typeof message === 'string') return []
  const names = Array.from({ length: message.length }, (_, i) => `{${i + 1}}`)
  const forms = names.flatMap((_, missing) => {
    try {
      return [message(...names.map((name, i) => (i === missing ? false : name)))]
    } catch {
      return []
    }
  })
  return [...new Set(forms)].filter(form => form !== shown && !form.includes('false'))
}

/** A message as a table cell, each of its forms on a line. */
function allForms(message: Messages[string]): string {
  const shown = show(message)
  return [shown, ...otherForms(message, shown).map(form => `Or: ${form}`)].map(cell).join('<br>')
}

function cell(text: string): string {
  return text.replaceAll('|', '\\|').replaceAll('\n', ' ').replaceAll('\u00a0', ' ')
}

export function reviewSheet(
  sources: ReadonlyMap<string, Readonly<Messages>>,
  translations: Readonly<Record<string, Messages>>,
  modules: Record<string, { default?: unknown; needsReview?: string[] }>,
): string {
  const lines = [
    '# Spanish safety wording: native review',
    '',
    '<!-- Generated by messages/review-sheet.ts; messages/i18n.test.ts checks it. Do not edit by hand: change the catalogue and run UPDATE_I18N_REVIEW=1 npx vitest run messages. -->',
    '',
    'These Spanish messages give health and safety guidance: burn times, SPF advice, seeking shade, UV categories and sunscreen amounts.',
    'A machine or a non-native speaker wrote the first draft, so a native speaker of Latin American Spanish checks each one before release ([ROADMAP item 46](../ROADMAP.md#46-languages-setup-and-the-app-in-spanish-built)).',
    'UV categories follow the WHO and PAHO Spanish terms (Bajo, Moderado, Alto, Muy alto, Extremo).',
    'Values such as times, UV readings and names appear as {1}, {2} and so on. A message that reads differently without one of them shows each form, after "Or:".',
    '',
    'How to review: for each row, check that the Spanish says the same thing as the English, in plain and friendly neutral Latin American Spanish with "tú".',
    'Write corrections in the Notes column (or send them to the owner); once a row is right, its key comes off the `needsReview` list in the Spanish catalogue and leaves this sheet.',
    '',
  ]
  let total = 0
  for (const spanishModule of Object.values(modules)) {
    if (!spanishModule.needsReview?.length) continue
    const entry = Object.entries(translations).find(([, t]) => t === spanishModule.default)
    if (!entry) continue
    const [namespace, translation] = entry
    const source = sources.get(namespace)
    if (!source) continue
    lines.push(`## ${namespace}`, '', CONTEXT[namespace] ?? namespace, '')
    lines.push('| Key | English | Spanish | Notes |', '| --- | --- | --- | --- |')
    for (const key of spanishModule.needsReview) {
      lines.push(`| \`${key}\` | ${allForms(source[key]!)} | ${allForms(translation[key]!)} |  |`)
      total += 1
    }
    lines.push('')
  }
  lines.push(`${total} messages to review.`, '')
  lines.push(
    '## Legal pages',
    '',
    'These are reviewed whole against the English, by a native speaker and by counsel, since they are legal text and give health and safety limits.',
    '',
    '| Page | Source | English | Notes |',
    '| --- | --- | --- | --- |',
  )
  for (const doc of DOCUMENTS) {
    lines.push(`| \`${doc.page}\` | \`${doc.source}\` | \`${doc.english}\` | ${doc.note} |`)
  }
  lines.push(
    '',
    '### Lines added since the first translation',
    '',
    'A reviewer who has read a page already checks just these.',
    '',
    '| Page | English version | Section | English | Spanish | Notes |',
    '| --- | --- | --- | --- | --- | --- |',
  )
  for (const change of DOCUMENT_CHANGES) {
    lines.push(
      `| \`${change.page}\` | ${change.version} | ${change.section} | ${change.english} | ${change.spanish} |  |`,
    )
  }
  lines.push('')
  return lines.join('\n')
}
