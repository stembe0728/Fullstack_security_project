import os
import secrets
from pathlib import Path
from typing import Annotated

import pymysql
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response
from fastapi.exception_handlers import http_exception_handler
from fastapi.responses import FileResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field


load_dotenv(Path(__file__).with_name(".env"))
app = FastAPI(title="Employee CRUD Demo")
security = HTTPBasic(auto_error=False)


@app.exception_handler(HTTPException)
async def handle_http_error(request: Request, error: HTTPException):
    if error.status_code == 401:
        error = HTTPException(
            status_code=401,
            detail="Invalid credentials",
            headers={"WWW-Authenticate": "Basic"},
        )
    return await http_exception_handler(request, error)


def open_db():
    return pymysql.connect(
        host=os.environ["DB_HOST"],
        port=int(os.environ.get("DB_PORT", "3306")),
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        database=os.environ["DB_NAME"],
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=True,
        connect_timeout=5,
    )


def get_db():
    with open_db() as connection:
        yield connection


Database = Annotated[pymysql.connections.Connection, Depends(get_db)]


def authenticate(
    credentials: Annotated[HTTPBasicCredentials | None, Depends(security)],
) -> str:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    with open_db() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT username, password FROM users WHERE username = %s",
                (credentials.username,),
            )
            user = cursor.fetchone()

    username_matches = secrets.compare_digest(
        credentials.username.encode("utf-8"),
        (user["username"] if user else "").encode("utf-8"),
    )
    password_matches = secrets.compare_digest(
        credentials.password.encode("utf-8"),
        (user["password"] if user else "").encode("utf-8"),
    )
    if user is None or not (username_matches and password_matches):
        raise HTTPException(
            status_code=401,
            detail="Invalid credentials",
            headers={"WWW-Authenticate": "Basic"},
        )
    return credentials.username


class EmployeeInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=100)
    department: str = Field(min_length=1, max_length=100)


class Employee(EmployeeInput):
    id: int


employees = APIRouter(prefix="/employees", dependencies=[Depends(authenticate)])


@employees.post("", response_model=Employee, status_code=201)
def create_employee(employee: EmployeeInput, connection: Database):
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO employees (name, department) VALUES (%s, %s)",
            (employee.name, employee.department),
        )
        return {"id": cursor.lastrowid, **employee.model_dump()}


@employees.get("", response_model=list[Employee])
def list_employees(connection: Database):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, name, department FROM employees ORDER BY id")
        return cursor.fetchall()


@employees.get("/{employee_id}", response_model=Employee)
def get_employee(employee_id: int, connection: Database):
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, name, department FROM employees WHERE id = %s",
            (employee_id,),
        )
        employee = cursor.fetchone()
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")
    return employee


@employees.put("/{employee_id}", response_model=Employee)
def update_employee(employee_id: int, employee: EmployeeInput, connection: Database):
    with connection.cursor() as cursor:
        cursor.execute(
            "UPDATE employees SET name = %s, department = %s WHERE id = %s",
            (employee.name, employee.department, employee_id),
        )
    return get_employee(employee_id, connection)


@employees.delete("/{employee_id}", status_code=204)
def delete_employee(employee_id: int, connection: Database):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM employees WHERE id = %s", (employee_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Employee not found")
    return Response(status_code=204)


app.include_router(employees)


@app.post("/auth/login")
def login(username: Annotated[str, Depends(authenticate)]):
    return {"username": username}


@app.get("/", include_in_schema=False)
def frontend():
    return FileResponse(Path(__file__).with_name("static") / "index.html")


app.mount(
    "/static",
    StaticFiles(directory=Path(__file__).with_name("static")),
    name="static",
)