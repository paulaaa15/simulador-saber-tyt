from rest_framework.pagination import PageNumberPagination


class Paginacion(PageNumberPagination):
    page_size = 10
    page_size_query_param = "tamano"
    max_page_size = 200
