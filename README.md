# Employee CRUD With FastAPI and MySQL

A beginner demo with all application code in `main.py`. Every employee endpoint
requires HTTP Basic credentials checked against the MySQL `users` table on each
request. No JWT or password hashing is used.

**Learning only:** user passwords are stored in plaintext as requested. Do not
use real passwords. Production applications need password hashing and HTTPS;
Basic authentication encodes credentials but does not encrypt them.

## 1. Install Dependencies
## Run the Full Stack with Docker

Requires Docker Engine with the Compose plugin. Copy `.env.example` to `.env`,
replace both database passwords with unique demo values, then start the app and
database:

```bash
cp .env.example .env
docker compose up --build
```

On first startup, MySQL creates the tables and sample employees from
`database/schema.sql`. Add an API login by opening a MySQL prompt:

```bash
docker compose exec db mysql -u root -p employee_demo
```

Enter `DB_ROOT_PASSWORD` when prompted, then run this SQL with a demo-only
password of your choice:

```sql
INSERT INTO users (username, password)
VALUES ('demo-user', 'replace-with-your-api-password');
```

Open http://127.0.0.1:8000 and sign in with that username and password. The API
and MySQL database run as separate services; MySQL is not exposed on the host.
The named database volume preserves data when containers stop. The schema
initialization script runs only when MySQL initializes an empty data directory.
Keep `.env` private and never use these demo credentials for real accounts.

To stop the stack, press Ctrl+C. Run `docker compose down` to stop and remove
the containers while retaining the database volume.

## 1. Install Dependencies

Requires Python 3.10+ and a running MySQL 8+ server.
From the workspace root:

```bash
cd simpleSecurityDemo
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

## 2. Prepare MySQL

In your MySQL administration client, run the following SQL. Replace both
password placeholders with your own demo-only values before executing it.
The database account connects the app to MySQL; the `users` row is the separate
HTTP Basic login used by API callers.

```sql
CREATE DATABASE employee_demo CHARACTER SET utf8mb4;
USE employee_demo;

CREATE TABLE users (
		id INT AUTO_INCREMENT PRIMARY KEY,
		username VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL UNIQUE,
		password VARCHAR(255) NOT NULL
);

CREATE TABLE employees (
		id INT AUTO_INCREMENT PRIMARY KEY,
		name VARCHAR(100) NOT NULL,
		department VARCHAR(100) NOT NULL
);

INSERT INTO users (username, password)
VALUES ('demo-user', 'replace-with-your-api-password');

INSERT INTO employees (name, department)
VALUES ('Alex Morgan', 'Engineering'), ('Sam Taylor', 'Finance');

CREATE USER 'employee_app'@'127.0.0.1'
IDENTIFIED BY 'replace-with-your-database-password';
GRANT SELECT ON employee_demo.users TO 'employee_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON employee_demo.employees
TO 'employee_app'@'127.0.0.1';
```

The app does not create tables or database accounts automatically. The
`cryptography` dependency supports MySQL's modern password authentication.

## 3. Configure and Run

Edit the provided `.env` file next to `main.py`:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=employee_app
DB_PASSWORD=replace-with-your-database-password
DB_NAME=employee_demo
```

Use the database password from `CREATE USER`, not the API user's password.
Quote values containing `#` or spaces. `.env` is ignored by Git; do not commit
secrets. Existing environment variables take precedence over `.env`. The old
`EMPLOYEE_API_USERNAME` and `EMPLOYEE_API_PASSWORD` variables are no longer used.
Restart the app after changing database settings.

```bash
python -m uvicorn main:app --reload
```

Open http://127.0.0.1:8000/docs and use **Authorize** with the credentials you
inserted into `users`. Documentation is public, but every employee operation
is protected. `--reload` is for development only.

## Endpoints

| Method | Path | Result |
| --- | --- | --- |
| POST | `/employees` | Create an employee; returns 201 |
| GET | `/employees` | List employees |
| GET | `/employees/{id}` | Read one employee |
| PUT | `/employees/{id}` | Replace an employee's name and department |
| DELETE | `/employees/{id}` | Delete an employee; returns 204 |

POST and PUT accept a JSON body with `name` and `department`. Both are required,
are trimmed, and must contain 1-100 characters. Unknown employee IDs return 404.

## Try It

These commands prompt for the API password rather than putting it in your shell
history. Use ASCII credentials for compatibility with FastAPI's Basic parser.

```bash
curl -i --user demo-user http://127.0.0.1:8000/employees

curl -i --user demo-user http://127.0.0.1:8000/employees \
	-H 'Content-Type: application/json' \
	-d '{"name":"Jordan Lee","department":"Finance"}'

curl -i --user demo-user http://127.0.0.1:8000/employees/1

curl -i --user demo-user -X PUT http://127.0.0.1:8000/employees/1 \
	-H 'Content-Type: application/json' \
	-d '{"name":"Alex Morgan","department":"Operations"}'

curl -i --user demo-user -X DELETE http://127.0.0.1:8000/employees/1
```

Missing, malformed, or invalid credentials return `401 Unauthorized`, JSON
`{"detail":"Invalid credentials"}`, and the `WWW-Authenticate: Basic` header.
Try `curl -i http://127.0.0.1:8000/employees` to see the response.

The app looks up the user with a parameterized query, then uses
`secrets.compare_digest` to compare credentials. Employee queries also use
parameters. Database failures are server errors, not invalid-credential errors;
check that MySQL is running and the schema and `.env` settings are correct.