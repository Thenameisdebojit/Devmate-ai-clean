export function getGreetingMessage(name?: string, now: Date = new Date()): string {
  const hours = now.getHours()
  const safeName = name?.trim() || ''

  const withName = (base: string) => {
    if (!safeName) return base
    return `${base}, ${safeName}`
  }

  if (hours >= 0 && hours < 4) {
    return withName('Late night') || 'Hello, night owl'
  }

  if (hours >= 4 && hours < 11) {
    return withName('Morning')
  }

  if (hours >= 11 && hours < 17) {
    return withName('Afternoon')
  }

  if (hours >= 17 && hours < 22) {
    return withName('Evening')
  }

  return withName('Late night')
}

