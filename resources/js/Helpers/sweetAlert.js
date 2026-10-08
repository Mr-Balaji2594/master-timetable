import Swal from 'sweetalert2'

// NOTE: SweetAlert2 renders `title` as HTML (parseHtmlToContainer -> innerHTML)
// while `titleText` is assigned with innerText. Every message shown from this
// module originates from a server flash prop that can contain user-supplied
// data (employee names, CSV row errors, emp_id), so `titleText` is used
// everywhere to keep it inert.
export const toast = Swal.mixin({
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 4000,
    timerProgressBar: true,
    didOpen: (toast) => {
        toast.onmouseenter = Swal.stopTimer
        toast.onmouseleave = Swal.resumeTimer
    }
})

export function showSuccess(message) {
    toast.fire({ icon: 'success', titleText: message })
}

export function showError(message) {
    toast.fire({ icon: 'error', titleText: message })
}

export function showWarning(message) {
    toast.fire({ icon: 'warning', titleText: message })
}

export function showConfirm(title, text) {
    return Swal.fire({
        titleText: title,
        text,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc3545',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Yes, delete it!',
        cancelButtonText: 'Cancel'
    })
}

export function showConfirmCustom({ title, text, icon = 'warning', confirmText = 'Yes', confirmColor = '#dc3545' }) {
    return Swal.fire({
        titleText: title,
        text,
        icon,
        showCancelButton: true,
        confirmButtonColor: confirmColor,
        cancelButtonColor: '#6c757d',
        confirmButtonText: confirmText,
        cancelButtonText: 'Cancel'
    })
}
