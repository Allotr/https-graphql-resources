#!/bin/bash
docker build -t https-graphql-resources .
docker tag https-graphql-resources rafaelpernil/https-graphql-resources:latest
docker push rafaelpernil/https-graphql-resources:latest

kubectl apply -f ./artifacts/deployment.yaml
kubectl apply -f ./artifacts/service.yaml

kubectl scale --replicas=0 deployment https-graphql-resources -n allotr
kubectl scale --replicas=1 deployment https-graphql-resources -n allotr