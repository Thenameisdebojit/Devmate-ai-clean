import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  stages: [
    { duration: '5m', target: 50 },
    { duration: '10m', target: 100 },
    { duration: '10m', target: 200 },
    { duration: '5m', target: 0 },
  ],
}

const BASE_URL = __ENV.KRE_BASE_URL || 'http://localhost:5000'

export default function () {
  const url = `${BASE_URL}/api/kre/search`
  const payload = JSON.stringify({
    query: 'Explain the differences between RNNs, CNNs, and transformers.',
    domain: 'general',
  })

  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
  }

  const res = http.post(url, payload, params)

  check(res, {
    'status is 200 or 429': (r) => r.status === 200 || r.status === 429,
  })

  sleep(0.5)
}

