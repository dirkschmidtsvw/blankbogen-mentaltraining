<?php
declare(strict_types=1);

require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');

session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => !empty($_SERVER['HTTPS']),
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();

function respond(int $status, array $data): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        try {
            $pdo = new PDO(
                'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
                DB_USER,
                DB_PASS,
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                ]
            );
        } catch (PDOException $e) {
            respond(500, ['error' => 'Datenbankverbindung fehlgeschlagen']);
        }
    }
    return $pdo;
}

function requireMethod(string $method, string $allowed): void
{
    if ($method !== $allowed) {
        respond(405, ['error' => 'Methode nicht erlaubt']);
    }
}

function requireUser(): int
{
    if (empty($_SESSION['user_id'])) {
        respond(401, ['error' => 'Bitte anmelden']);
    }
    return (int)$_SESSION['user_id'];
}

function startUserSession(int $id, string $username): void
{
    session_regenerate_id(true);
    $_SESSION['user_id'] = $id;
    $_SESSION['username'] = $username;
}

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? 'diary';

// Schreibende Anfragen nur mit diesem Header: Fremde Seiten können ihn ohne CORS-Freigabe nicht setzen.
if ($method !== 'GET' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'fetch') {
    respond(403, ['error' => 'Ungültige Anfrage']);
}

$input = $method === 'POST' ? (json_decode(file_get_contents('php://input'), true) ?? []) : [];

switch ($action) {
    case 'me':
        requireMethod($method, 'GET');
        respond(200, [
            'user' => empty($_SESSION['user_id']) ? null : ['username' => $_SESSION['username']],
        ]);

    case 'register':
        requireMethod($method, 'POST');
        if (!ALLOW_REGISTRATION) {
            respond(403, ['error' => 'Registrierung ist deaktiviert']);
        }
        $username = trim((string)($input['username'] ?? ''));
        $password = (string)($input['password'] ?? '');
        if (!preg_match('/^[A-Za-z0-9_.-]{3,30}$/', $username) || strlen($password) < 8 || strlen($password) > 200) {
            respond(400, ['error' => 'Benutzername (3–30 Zeichen: Buchstaben, Ziffern, _ . -) oder Passwort (mind. 8 Zeichen) ungültig']);
        }
        try {
            $stmt = db()->prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)');
            $stmt->execute([$username, password_hash($password, PASSWORD_DEFAULT)]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                respond(409, ['error' => 'Benutzername ist bereits vergeben']);
            }
            respond(500, ['error' => 'Konto konnte nicht erstellt werden']);
        }
        startUserSession((int)db()->lastInsertId(), $username);
        respond(201, ['user' => ['username' => $username]]);

    case 'login':
        requireMethod($method, 'POST');
        $username = trim((string)($input['username'] ?? ''));
        $password = (string)($input['password'] ?? '');
        $stmt = db()->prepare('SELECT id, username, password_hash FROM users WHERE username = ?');
        $stmt->execute([$username]);
        $user = $stmt->fetch();
        if (!$user || !password_verify($password, $user['password_hash'])) {
            respond(401, ['error' => 'Benutzername oder Passwort falsch']);
        }
        startUserSession((int)$user['id'], $user['username']);
        respond(200, ['user' => ['username' => $user['username']]]);

    case 'logout':
        requireMethod($method, 'POST');
        $_SESSION = [];
        session_destroy();
        respond(200, ['ok' => true]);

    case 'diary':
        $userId = requireUser();
        $pdo = db();

        if ($method === 'GET') {
            $stmt = $pdo->prepare(
                'SELECT id, entry_date, rating, notes FROM diary_entries
                 WHERE user_id = ? ORDER BY entry_date DESC, id DESC LIMIT 200'
            );
            $stmt->execute([$userId]);
            respond(200, $stmt->fetchAll());
        }

        if ($method === 'POST') {
            $date = (string)($input['entry_date'] ?? '');
            $ratingRaw = $input['rating'] ?? '';
            $rating = ($ratingRaw === '' || $ratingRaw === null) ? null : (int)$ratingRaw;
            $notes = trim((string)($input['notes'] ?? ''));

            $validDate = DateTime::createFromFormat('Y-m-d', $date) !== false;
            $validRating = $rating === null || ($rating >= 1 && $rating <= 5);
            $validNotes = $notes !== '' && mb_strlen($notes) <= 2000;

            if (!$validDate || !$validRating || !$validNotes) {
                respond(400, ['error' => 'Ungültige Eingabe']);
            }

            $stmt = $pdo->prepare('INSERT INTO diary_entries (user_id, entry_date, rating, notes) VALUES (?, ?, ?, ?)');
            $stmt->execute([$userId, $date, $rating, $notes]);
            respond(201, ['id' => (int)$pdo->lastInsertId()]);
        }

        if ($method === 'DELETE') {
            $id = (int)($_GET['id'] ?? 0);
            $stmt = $pdo->prepare('DELETE FROM diary_entries WHERE id = ? AND user_id = ?');
            $stmt->execute([$id, $userId]);
            respond(200, ['deleted' => $stmt->rowCount()]);
        }

        respond(405, ['error' => 'Methode nicht erlaubt']);

    default:
        respond(404, ['error' => 'Unbekannte Aktion']);
}
