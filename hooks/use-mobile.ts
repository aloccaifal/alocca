import * as React from "react"

const MOBILE_BREAKPOINT = 768

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

function getSnapshot() {
  return window.innerWidth < MOBILE_BREAKPOINT
}

/**
 * No servidor não há window: o false vira o valor do primeiro render hidratado,
 * igual ao que o useState(undefined) + !! devolvia antes.
 */
function getServerSnapshot() {
  return false
}

/**
 * useSyncExternalStore em vez de useState + useEffect: o setState síncrono
 * dentro do efeito cascateava renderizações (react-hooks/set-state-in-effect).
 * Funções no escopo do módulo mantêm a assinatura estável, então o listener não
 * é re-registrado a cada render.
 */
export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  )
}
