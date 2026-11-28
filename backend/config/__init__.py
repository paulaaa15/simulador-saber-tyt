"""Usa PyMySQL como controlador MySQL/MariaDB.

PyMySQL es 100 % Python, así que se instala sin compilar nada (necesario en Vercel).
Django exige mysqlclient >= 2.2.1, por eso se declara una versión compatible.
"""
import pymysql

pymysql.version_info = (2, 2, 1, "final", 0)
pymysql.install_as_MySQLdb()
