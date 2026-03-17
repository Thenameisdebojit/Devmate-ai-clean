import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  vus: 10,
  duration: '10m',
}

const BASE_URL = __ENV.KRE_BASE_URL || 'http://localhost:5000'

export default function () {
  const url = `${BASE_URL}/api/kre/search`
  const payload = JSON.stringify({
    query: 'What is a transformer model in machine learning?',
    domain: 'general',
  })

  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
  }

  const res = http.post(url, payload, params)

  check(res, {
    'status is 200': (r) => r.status === 200,
  })

  sleep(1)
}

