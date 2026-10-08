<?php
/**
 * Creates or resets the initial admin account.
 *
 * Credentials are NEVER hardcoded. Supply them via environment variables or
 * CLI arguments, otherwise a random password is generated and printed once.
 *
 *   DB_HOST=localhost DB_USER=root DB_PASS=secret DB_NAME=college_timetable \
 *   ADMIN_EMP_ID=ADMIN001 ADMIN_PASSWORD=... php db/create_admin.php
 *
 *   php db/create_admin.php --host=... --user=... --pass=... --name=... \
 *                           --emp-id=ADMIN001 --password=...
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
    $generated = true;
} else {
    $generated = false;
}

$conn = new mysqli($host, $user, $pass, $name);

if ($conn->connect_error) {
    fwrite(STDERR, 'Connection failed: ' . $conn->connect_error . PHP_EOL);
    exit(1);
}

$departmentId = (int) (getenv('ADMIN_DEPARTMENT_ID') ?: 1);
$stmt = $conn->prepare(
    'INSERT INTO employees (emp_id, department_id, name, designation, role, password, is_active, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, 1, 1)
     ON DUPLICATE KEY UPDATE password = VALUES(password), role = VALUES(role), must_change_password = 1'
);

if (!$stmt) {
    fwrite(STDERR, 'Prepare failed: ' . $conn->error . PHP_EOL);
    exit(1);
}

$name = getenv('ADMIN_NAME') ?: 'System Administrator';
$designation = getenv('ADMIN_DESIGNATION') ?: 'Admin';
$stmt->bind_param(
    'sissss',
    $empId,
    $departmentId,
    $name,
    $designation,
    $role = 'admin',
    $hash = password_hash($password, PASSWORD_DEFAULT)
);
$stmt->execute();
$stmt->close();
$conn->close();

echo 'Admin account created/updated. Username: ' . $empId . PHP_EOL;
if ($generated) {
    echo 'Generated password (shown once, not stored anywhere else): ' . $password . PHP_EOL;
    echo 'The account is flagged must_change_password and must rotate it on first login.' . PHP_EOL;
}
