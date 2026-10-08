<?php
/**
 * Runs db/setup.sql against the configured database.
 *
 * Credentials come from the environment only (DB_HOST / DB_USER / DB_PASS /
 * DB_NAME) or from CLI flags --host= --user= --pass= --name=.
 */

$opts = getopt('', ['host::', 'user::', 'pass::', 'name::']);

$host = $opts['host'] ?? getenv('DB_HOST') ?: 'localhost';
$user = $opts['user'] ?? getenv('DB_USER') ?: 'root';
$pass = $opts['pass'] ?? (string) (getenv('DB_PASS') !== false ? getenv('DB_PASS') : '');
$name = $opts['name'] ?? getenv('DB_NAME') ?: 'college_timetable';

$conn = new mysqli($host, $user, $pass, $name);

if ($conn->connect_error) {
    fwrite(STDERR, 'Connection failed: ' . $conn->connect_error . PHP_EOL);
    exit(1);
}

$sql = file_get_contents(__DIR__ . '/setup.sql');

if ($sql === false) {
    fwrite(STDERR, 'Unable to read db/setup.sql' . PHP_EOL);
    exit(1);
}

if ($conn->multi_query($sql)) {
    echo 'Database setup completed successfully!' . PHP_EOL;
    echo 'No admin account was created. Run db/create_admin.php to create one.' . PHP_EOL;
} else {
    fwrite(STDERR, 'Error: ' . $conn->error . PHP_EOL);
    exit(1);
}

$conn->close();
