import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/copiloto')({
  beforeLoad: () => {
    throw redirect({ to: '/vida-diaria' })
  },
})
