# @secretlint/secretlint-rule-database-connection-string

A Secretlint rule to detect hardcoded passwords in database connection strings for MongoDB, MySQL, and PostgreSQL.

This rule detects URI format database connection strings that contain hardcoded credentials for MongoDB, MySQL, and PostgreSQL.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md).

## MessageIDs

### MongoDBConnection

Report when hardcoded credentials are found in MongoDB connection strings.

Detects:
- Standard URI format: `mongodb://user:password@host:port/database`
- MongoDB Atlas SRV format: `mongodb+srv://user:password@cluster.mongodb.net/database`
- Connection strings within quoted strings and environment variable assignments

**Good:**
```
const uri = "mongodb://localhost:27017/mydb";
const uri = "mongodb://username:${PASSWORD}@host:27017/mydb";
const uri = "mongodb://username:REPLACE_WITH_PASSWORD@localhost:27017/mydb";  // placeholder
const uri = "mongodb+srv://user:{password}@cluster.mongodb.net/test";
const uri = "mongodb://mongodb:mongodb@localhost:27017/mydb";  // identical example credentials
```

**Bad:**
```
const uri = "mongodb://user:s3cr3tP4ss@cluster.mongodb.net/mydb";
MONGO_URI="mongodb://admin:realP@ssw0rd@cluster.mongodb.net/production";
mongodb+srv://app:c0mpl3xPwd@cluster0.mongodb.net/mydb?retryWrites=true;
```

### MySQLConnection

Report when hardcoded credentials are found in MySQL connection strings.

Detects:
- URI format: `mysql://user:password@host:port/database`
- JDBC format: `jdbc:mysql://user:password@host:port/database`
- X DevAPI format: `mysqlx://user:password@host:port/database`

**Good:**
```
const uri = "mysql://localhost:3306/mydb";
const uri = "mysql://user:${PASSWORD}@host:3306/mydb";
const uri = "mysql://user:REPLACE_WITH_PASSWORD@localhost:3306/mydb";  // placeholder
const uri = "mysql://mysql:mysql@localhost:3306/mydb";  // identical example credentials
```

**Bad:**
```
const uri = "mysql://user:hardcodedpass@db.company.com:3306/mydb";
const jdbc = "jdbc:mysql://admin:s3cr3tPwd@db.company.com:3306/app";
```

### PostgreSQLConnection

Report when hardcoded credentials are found in PostgreSQL connection strings.

Detects:
- URI format: `postgresql://user:password@host:port/database`
- Alternative URI format: `postgres://user:password@host:port/database`

**Good:**
```
const uri = "postgresql://localhost:5432/mydb";
const uri = "postgres://user:${PASSWORD}@host:5432/mydb";
const uri = "postgres://user:REPLACE_WITH_PASSWORD@localhost:5432/mydb";  // placeholder
const uri = "postgres://postgres:postgres@localhost:5432/mydb";  // identical example credentials
```

**Bad:**
```
const uri = "postgres://user:secretpass@db.company.com:5432/mydb";
create_engine('postgresql://postgres:c0mpl3xPwd@db.company.com:5432/mydb')
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string) to exclude specific patterns from detection.

## False Positive Prevention

This rule includes several mechanisms to prevent false positives:

1. **Variable Pattern Detection**: Automatically ignores common variable patterns like `${PASSWORD}`, `$password`, `{password}`, `{{username}}` in the password, and `${HOST}` in the host
2. **Placeholder Detection**: Skips common placeholder values like `password`, `username`, `YOUR_PASSWORD`, etc.
3. **Identical Credential Detection**: Skips credentials whose username and password are exactly the same
4. **Repetitive Password Detection**: Skips passwords made by repeating the same character
5. **Minimum Length**: Requires passwords to be at least 4 characters long to reduce noise
6. **Bracket and Mask Detection**: Skips a password in brackets, such as `[YOUR-PASSWORD]` and `<password>`, in bold of Markdown, such as `**password**`, and a masked password, such as `***`
7. **Local Host Detection**: Skips a database of the local machine (`localhost`, `127.0.0.1`, `[::1]`, `0.0.0.0`, `host.docker.internal`), and a host name without a dot, such as the service name `db` of Docker Compose. The password is useful only inside that machine or network. If a connection string has many hosts, all of them must be local, an example, or a variable. A connection string with the `host` or `hostaddr` option, such as `?host=/cloudsql/...`, is reported.
8. **Regular Expression Detection**: Skips a regular expression that parses a connection string, such as `postgres://([^:]+):([^@]+)@`
9. **Example Domain Detection**: Skips a host in a domain that [RFC 2606](https://www.rfc-editor.org/rfc/rfc2606) reserves for documents and tests: `example.com`, `example.net`, `example.org`, `.example`, `.test`, `.invalid`, and `.localhost`. No real database has such a name.

A private IP address and a name such as `db.internal` are reported, because many machines can connect to them.

Example patterns that are **ignored**:
```
mongodb://username:password@localhost:27017/database
mysql://user:${PASSWORD}@host:3306/db
postgresql://{username}:{password}@host:5432/db
postgresql://postgres:postgres@localhost:5432/db
postgresql://postgres:[YOUR-PASSWORD]@db.abcdefghijklmnop.supabase.co:5432/postgres
postgresql://app:s3cr3tPwd@db:5432/app
postgresql://app:s3cr3tPwd@db.example.com:5432/app
```
