import { useEffect, useState } from 'react';
import axios from 'axios';

/**
 * Hook for checking resource availability
 * Fetches availability from the backend API
 *
 * Usage:
 * const { availableUnits, isLoading, error } = useResourceAvailability(
 *   'auditorium', '2024-01-15', '10:00', '12:00', 2
 * );
 */
export const useResourceAvailability = (
  resourceType,
  date,
  startTime,
  endTime,
  quantity
) => {
  const [availableUnits, setAvailableUnits] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchAvailability = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await axios.get('/api/resources/availability', {
          params: {
            resource_type: resourceType,
            date,
            start_time: startTime,
            end_time: endTime,
            quantity,
          },
        });

        if (!cancelled) {
          setAvailableUnits(response.data.available_units || []);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e.response?.data?.message || 'Failed to check availability');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchAvailability();

    return () => {
      cancelled = true;
    };
  }, [resourceType, date, startTime, endTime, quantity]);

  return { availableUnits, isLoading, error };
};

/**
 * Hook for checking resource conflict status
 * Returns whether a time slot has conflicts
 */
export const useResourceConflict = (
  resourceType,
  date,
  startTime,
  endTime
) => {
  const [hasConflict, setHasConflict] = useState(false);
  const [conflictMessage, setConflictMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const checkConflict = async () => {
      setIsLoading(true);
      setHasConflict(false);
      setConflictMessage('');

      try {
        const response = await axios.get('/api/resources/conflict', {
          params: {
            resource_type: resourceType,
            date,
            start_time: startTime,
            end_time: endTime,
          },
        });

        if (!cancelled) {
          setHasConflict(response.data.has_conflict || false);
          setConflictMessage(response.data.message || '');
        }
      } catch (e) {
        if (!cancelled) {
          setHasConflict(true);
          setConflictMessage(e.response?.data?.message || 'Conflict check failed');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    checkConflict();

    return () => {
      cancelled = true;
    };
  }, [resourceType, date, startTime, endTime]);

  return { hasConflict, conflictMessage, isLoading };
};

/**
 * Hook for fetching resource calendar data
 * Returns availability by date for admin calendar view
 */
export const useResourceCalendar = (resourceType) => {
  const [calendarData, setCalendarData] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchCalendar = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await axios.get('/api/resources/calendar', {
          params: { resource_type: resourceType },
        });

        if (!cancelled) {
          setCalendarData(response.data.calendar || {});
        }
      } catch (e) {
        if (!cancelled) {
          setError(e.response?.data?.message || 'Failed to fetch calendar data');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchCalendar();

    return () => {
      cancelled = true;
    };
  }, [resourceType]);

  return { calendarData, isLoading, error };
};

/**
 * Helper function to format time range display
 */
export const formatTimeRange = (startTime, endTime) => {
  const start = new Date(`1970-01-01T${startTime}:00`);
  const end = new Date(`1970-01-01T${endTime}:00`);
  const startHour = start.getHours().toString().padStart(2, '0');
  const startMin = start.getMinutes().toString().padStart(2, '0');
  const endHour = end.getHours().toString().padStart(2, '0');
  const endMin = end.getMinutes().toString().padStart(2, '0');

  return `${startHour}:${startMin} - ${endHour}:${endMin}`;
};

/**
 * Hook for checking booking eligibility
 * Combines availability and conflict checks
 */
export const useBookingEligibility = (
  resourceType,
  date,
  startTime,
  endTime,
  quantity
) => {
  const { availableUnits, isLoading: availLoading, error: availError } = useResourceAvailability(
    resourceType,
    date,
    startTime,
    endTime,
    quantity
  );

  const { hasConflict, conflictMessage, isLoading: conflictLoading } = useResourceConflict(
    resourceType,
    date,
    startTime,
    endTime
  );

  const [isEligible, setIsEligible] = useState(false);
  const [eligibilityError, setEligibilityError] = useState('');

  useEffect(() => {
    if (availError) {
      setEligibilityError(availError);
      setIsEligible(false);
      return;
    }

    if (hasConflict) {
      setIsEligible(false);
      setEligibilityError(conflictMessage || 'Time slot has a conflict with an existing booking');
      return;
    }

    // Check if enough units are available
    if (availableUnits.length >= quantity) {
      setIsEligible(true);
      setEligibilityError('');
    } else {
      setIsEligible(false);
      setEligibilityError(
        `Only ${availableUnits.length} of ${quantity} resource unit(s) are available for the selected time`
      );
    }
  }, [availableUnits.length, hasConflict, conflictMessage, availError, quantity]);

  return { isEligible, eligibilityError, isLoading: availLoading || conflictLoading };
};

export default useResourceAvailability;