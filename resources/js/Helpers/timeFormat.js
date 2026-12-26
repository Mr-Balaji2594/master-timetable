export function formatTime12(timeStr) {
    if (!timeStr) return ''
    const [hStr, mStr] = String(timeStr).slice(0, 5).split(':')
    const h24 = Number(hStr)
    if (Number.isNaN(h24) || mStr === undefined) return String(timeStr).slice(0, 5)
    const ampm = h24 >= 12 ? 'PM' : 'AM'
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12
    return `${String(h12).padStart(2, '0')}:${mStr} ${ampm}`
}

export function formatDateToTime12(dateObj) {
    if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '-'
    return dateObj.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    })
}

export function parse24To12(timeStr) {
    if (!timeStr) return { hour: '', minute: '00', ampm: 'AM' }
    const [hStr, mStr = '00'] = String(timeStr).slice(0, 5).split(':')
    const h24 = Number(hStr)
    if (Number.isNaN(h24)) return { hour: '', minute: '00', ampm: 'AM' }
    const ampm = h24 >= 12 ? 'PM' : 'AM'
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12
    return { hour: String(h12).padStart(2, '0'), minute: mStr.padStart(2, '0'), ampm }
}

export function to24Time(hour12, minute, ampm) {
    if (!hour12) return ''
    let h = Number(hour12) % 12
    if (ampm === 'PM') h += 12
    return `${String(h).padStart(2, '0')}:${String(minute || '00').padStart(2, '0')}`
}
