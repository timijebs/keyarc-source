import { mount } from 'svelte'
// Self-hosted fonts: no request to Google, so nothing about the visitor leaves this site.
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import './app.css'
import App from './App.svelte'
import { initI18n } from './lib/i18n'
import { inject } from '@vercel/analytics'

// Cookieless page-view counts (Vercel Web Analytics), production only. The
// script and its beacon are same-origin (/_vercel/insights), so the strict
// CSP stays 'self'. It never sees the user's collection or anything they do
// in the app: only the page URL, referrer, country and device type.
if (import.meta.env.PROD) inject({ mode: 'production' })

// Load the user's language (saved choice, else browser language) before the
// first render so the UI never flashes in English.
initI18n().finally(() => {
  mount(App, { target: document.getElementById('app')! })
})
