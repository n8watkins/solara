// A local stand-in for Open-Meteo's commercial API, for the signed-in e2e suite.
//
// run.mjs starts it and points the Functions emulator's forecast proxy at it
// (OPEN_METEO_API_BASE, honored only inside the emulator; see
// functions/src/forecast/config.ts). It answers /v1/forecast with a fixed forecast when
// the API key matches, and counts the calls so a test can see the proxy's cache work.
import { createServer } from 'node:http'

/**
 * The forecast it serves: every hour of today and tomorrow (UTC), all alike. The proxy
 * refuses an answer without hours for the rest of today.
 */
function fakeForecast() {
  const midnight = new Date().setUTCHours(0, 0, 0, 0)
  const time = Array.from({ length: 48 }, (_, hour) =>
    new Date(midnight + hour * 3_600_000).toISOString().slice(0, 16),
  )
  return {
    timezone: 'UTC',
    current: { uv_index: 7.2, temperature_2m: 26.4, weathercode: 1 },
    hourly: {
      time,
      uv_index: time.map(() => 7.2),
      temperature_2m: time.map(() => 26.4),
      weathercode: time.map(() => 1),
      cloudcover: time.map(() => 10),
    },
  }
}

export function startFakeOpenMeteo({ host = '127.0.0.1', port, apiKey }) {
  const calls = []
  const server = createServer((req, res) => {
    const url = new URL(req.url, `http://${host}`)
    if (url.pathname === '/__test/calls') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(calls))
      return
    }
    if (url.pathname !== '/v1/forecast') {
      res.writeHead(404).end()
      return
    }
    calls.push(Object.fromEntries(url.searchParams))
    if (url.searchParams.get('apikey') !== apiKey) {
      res.writeHead(401, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: true, reason: 'Invalid API key' }))
      return
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(fakeForecast()))
  })
  return new Promise(resolveStarted => server.listen(port, host, () => resolveStarted(server)))
}
