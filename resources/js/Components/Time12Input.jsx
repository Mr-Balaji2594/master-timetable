import { Form } from 'react-bootstrap'
import { Controller } from 'react-hook-form'
import { parse24To12, to24Time } from '../Helpers/timeFormat'

const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

export function Time12Input({
    value,
    onChange,
    size,
    isInvalid = false,
    disabled = false,
    ariaLabelPrefix = 'Time',
}) {
    const { hour, minute, ampm } = parse24To12(value)
    const update = (nextHour, nextMin, nextAmpm) => {
        onChange(to24Time(nextHour, nextMin, nextAmpm))
    }

    return (
        <div className="d-flex gap-1">
            <Form.Select
                size={size}
                aria-label={`${ariaLabelPrefix} hour`}
                value={hour}
                isInvalid={isInvalid}
                disabled={disabled}
                onChange={(e) => update(e.target.value, minute, ampm)}
            >
                <option value="">HH</option>
                {HOURS_12.map((h) => (
                    <option key={h} value={h}>{h}</option>
                ))}
            </Form.Select>
            <Form.Select
                size={size}
                aria-label={`${ariaLabelPrefix} minute`}
                value={hour ? minute : ''}
                isInvalid={isInvalid}
                disabled={disabled || !hour}
                onChange={(e) => update(hour, e.target.value, ampm)}
            >
                {!hour && <option value="">MM</option>}
                {MINUTES_60.map((m) => (
                    <option key={m} value={m}>{m}</option>
                ))}
            </Form.Select>
            <Form.Select
                size={size}
                aria-label={`${ariaLabelPrefix} AM/PM`}
                value={ampm}
                isInvalid={isInvalid}
                disabled={disabled || !hour}
                onChange={(e) => update(hour, minute, e.target.value)}
            >
                <option value="AM">AM</option>
                <option value="PM">PM</option>
            </Form.Select>
        </div>
    )
}

export function Time12Field({ name, label, control, errors, size, disabled = false }) {
    const err = errors?.[name]?.message
    return (
        <Form.Group className="mb-3">
            <Form.Label>{label}</Form.Label>
            <Controller
                name={name}
                control={control}
                render={({ field }) => (
                    <Time12Input
                        value={field.value}
                        onChange={field.onChange}
                        size={size}
                        isInvalid={!!err}
                        disabled={disabled}
                        ariaLabelPrefix={label}
                    />
                )}
            />
            {err && <div className="invalid-feedback d-block">{err}</div>}
        </Form.Group>
    )
}
