#!/bin/bash
docker tag https-graphql-resources rafaelpernil/https-graphql-resources
docker buildx build --push --platform linux/arm64,linux/amd64  --tag rafaelpernil/https-graphql-resources .

