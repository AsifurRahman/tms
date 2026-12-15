-- Shared by docker-compose and Testcontainers. Runs once as the postgres superuser.
CREATE ROLE tms_owner LOGIN PASSWORD 'owner_dev';
CREATE ROLE tms_app LOGIN PASSWORD 'app_dev' NOSUPERUSER NOBYPASSRLS;
CREATE DATABASE tms OWNER tms_owner;
GRANT CONNECT ON DATABASE tms TO tms_app;
