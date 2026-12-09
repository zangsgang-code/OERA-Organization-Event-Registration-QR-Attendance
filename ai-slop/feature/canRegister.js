// Checks if a student can register for an event
function canRegister(event, student) {
  // Check if event and student exist
  if (!event || !student) {
    return false;
  }

  // Check if event is full
  if (event.registeredStudents.length >= event.capacity) {
    return false;
  }

  // Check if student is already registered
  if (event.registeredStudents.includes(student.id)) {
    return false;
  }

  // Check if event date has passed
  const eventDate = new Date(event.date);
  const today = new Date();
  if (eventDate < today) {
    return false;
  }

  return true;
}

module.exports = canRegister;
