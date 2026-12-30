import { createInertiaApp, router } from '@inertiajs/react'
import { createRoot } from 'react-dom/client'
import { Buffer } from 'buffer'
import '../css/shadcn-ui.css'
import TopLoader from './Components/TopLoader'
import { showError } from './Helpers/sweetAlert'

// @react-pdf/renderer expects Node globals in the browser
if (typeof window.Buffer === 'undefined') window.Buffer = Buffer
if (typeof window.global === 'undefined') window.global = window

const SKIP_PRESERVE_SCROLL_PATHS = ['/logout', '/login', '/impersonate/leave', '/totp/cancel']

router.on('before', (event) => {
    const visit = event.detail?.visit
    if (!visit) return
    const method = String(visit.method || 'get').toLowerCase()
    if (['post', 'put', 'patch', 'delete'].includes(method)) {
        const pathname = visit.url?.pathname || ''
        if (!SKIP_PRESERVE_SCROLL_PATHS.includes(pathname)) {
            visit.preserveScroll = true
        }
    }
})

router.on('invalid', (event) => {
    const status = event.detail.response?.status
    if (status >= 500) {
        event.preventDefault()
        showError('Something went wrong. The administrator has been notified.')
    }
})

router.on('exception', (event) => {
    console.error('Inertia request exception:', event.detail)
    event.preventDefault()
    showError('A network or server error occurred. Please try again.')
})

createInertiaApp({
    resolve: (name) => {
        const pages = import.meta.glob('./Pages/**/*.{jsx,tsx}')
        const page = pages[`./Pages/${name}.jsx`]
        if (!page) {
            throw new Error(`Page not found: ${name}`)
        }
        return page()
    },
    setup({ el, App, props }) {
        const root = createRoot(el)
        root.render(
            <>
                <TopLoader />
                <App {...props} />
            </>
        )
    },
})
