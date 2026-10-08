<?php
/**
 * Resets the initial admin account password.
 *
 * The new password is generated randomly (or supplied via env/CLI) and printed
 * once. No credential is stored in this file.
 *
 *   DB_HOST=localhost DB_USER=root DB_PASS=secret DB_NAME=college_timetable \
 *   ADMIN_EMP_ID=ADMIN001 php db/update_admin.php
 */

$opts = getopt('', ['host::', 'user::', 'pass::', 'name::', 'emp-id::', 'password::']);

$host = $opts['host'] ?? getenv('DB_HOST') ?: 'localhost';
$user = $opts['user'] ?? getenv('DB_USER') ?: 'root';
$pass = $opts['pass'] ?? (string) (getenv('DB_PASS') !== false ? getenv('DB_PASS') : '');
$name = $opts['name'] ?? getenv('DB_NAME') ?: 'college_timetable';

$empId = $opts['emp-id'] ?? getenv('ADMIN_EMP_ID') ?: 'ADMIN001';
$password = $opts['password'] ?? (string) (getenv('ADMIN_PASSWORD') ?: '');

if ($password === '') {
    $password = bin2hex(random_bytes(16));
    echo 'Generated password (shown once): ' . $password . PHP_EOL;
}

$conn = new mysqli($host, $user, $pass, $name);

if ($conn->connect_error) {
    fwrite(STDERR, 'Connection failed: ' . $conn->connect_error . PHP_EOL);
    exit(1);
}

$stmt = $conn->prepare(
    'UPDATE employees SET password = ?, must_change_password = 1 WHERE emp_id = ?'
);

if (!$stmt) {
    fwrite(STDERR, 'Prepare failed: ' . $conn->error . PHP_EOL);
    exit(1);
}

$hash = password_hash($password, PASSWORD_DEFAULT);
$stmt->bind_param('ss', $hash, $empId);
$stmt->execute();

if ($stmt->affected_rows === 0) {
    fwrite(STDERR, 'No employee matched emp_id=' . $empId . PHP_EOL);
    exit(1);
}

$stmt->close();
$conn->close();

echo 'Admin password updated for ' . $empId . PHP_EOL;
