import { mount } from 'svelte'
// Self-hosted fonts: no request to Google, so nothing about the visitor leaves this site.
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import './app.css'
import App from './App.svelte'
import { initI18n } from './lib/i18n'

// Load the user's language (saved choice, else browser language) before the
// first render so the UI never flashes in English.
initI18n().finally(() => {
  mount(App, { target: document.getElementById('app')! })
})
